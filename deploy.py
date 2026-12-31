"""One-shot deploy of the reviewed DRIMIT tree. Run in an authenticated Google Cloud Shell."""
import json

import re
import secrets
import subprocess
import sys
import tempfile
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

RELEASE = "9bfcc75ab70b439eac117627048dcff2475c66c0"
TREE = "694f5f47703601b05ac86a76b4004b250211cf00"
ROOT = Path(__file__).resolve().parent
PROJECT = json.loads((ROOT / "firebase-applet-config.json").read_text())["projectId"]
PREFIX = "drimit-gemini-"


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def cloud(*args):
    cmd = ["gcloud", *args, "--project=" + PROJECT, "--quiet", "--format=json"]
    output = subprocess.check_output(cmd, text=True)
    return json.loads(output) if output.strip() else None


def urls(service):
    meta = service["metadata"]
    extra = json.loads(meta.get("annotations", {}).get("run.googleapis.com/urls", "[]"))
    return {u.rstrip("/") for u in [service.get("status", {}).get("url", ""), *extra]}


def find_service(target):
    found = []
    for s in cloud("run", "services", "list"):
        if s["metadata"]["name"] != "drimit":
            continue
        region = s["metadata"]["labels"]["cloud.googleapis.com/location"]
        detail = describe(region)
        if target in urls(detail):
            found.append((region, detail))
    require(len(found) == 1, "URL does not uniquely match an existing drimit service in " + PROJECT)
    return found[0]


def describe(region):
    return cloud("run", "services", "describe", "drimit", "--region=" + region)


def current(s):
    serving = [t for t in s["status"]["traffic"] if t.get("percent", 0)]
    require(len(serving) == 1 and serving[0]["percent"] == 100, "Unexpected traffic split. No automatic rollout.")
    return serving[0]["revisionName"]


def build(region):
    repo = "drimit-releases"
    repos = cloud("artifacts", "repositories", "list", "--location=" + region) or []
    existing = next((r for r in repos if r["name"].endswith("/" + repo)), None)
    if existing:
        require(existing["format"] == "DOCKER", "Existing repository is not a Docker repository.")
    else:
        cloud("artifacts", "repositories", "create", repo, "--location=" + region, "--repository-format=docker")
    image = f"{region}-docker.pkg.dev/{PROJECT}/{repo}/drimit:{RELEASE[:12]}-{secrets.token_hex(3)}"
    with tempfile.TemporaryDirectory() as tmp:
        # Use only the immutable release, never a local .env, gcloud config or dirty file.
        bundle = subprocess.check_output(["git","archive",RELEASE,"package.json","package-lock.json","src",
            "public","next.config.ts","tsconfig.json","server","server.mjs","firebase-applet-config.json","Dockerfile.render"],cwd=ROOT)
        subprocess.run(["tar","-xf","-","-C",tmp],input=bundle,check=True)
        ctx = Path(tmp)
        runtime = (ctx / "Dockerfile.render").read_text().replace("COPY out ./out", "COPY --from=builder /app/out ./out")
        require("--from=builder" in runtime, "Unexpected Dockerfile")
        (ctx / "Dockerfile").write_text("""FROM node:24-bookworm-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
""" + runtime)
        # The repository's default .gcloudignore excludes src, so upload this isolated context.
        (ctx / ".gcloudignore").write_text(".git\n.env*\nnode_modules\n")
        subprocess.run(["gcloud","builds","submit",tmp,"--tag="+image,"--project="+PROJECT,
                        "--region="+region,"--quiet","--timeout=1200s"],check=True)
    return image


def configure_identity(number):
    label = "drimit-vault-runtime"
    email = f"{label}@{PROJECT}.iam.gserviceaccount.com"
    display = "DRIMIT isolated vault runtime"
    accounts = cloud("iam","service-accounts","list") or []
    account = next((a for a in accounts if a["email"] == email), None)
    if account:
        require(account.get("displayName") == display and not account.get("disabled"),
                "Runtime account name is already in use. Check IAM.")
    else:
        cloud("iam","service-accounts","create",label,"--display-name="+display)
    prefix = f"projects/{number}/secrets/{PREFIX}"
    condition = f"title=drimitGeminiOnly,expression=resource.name.startsWith('{prefix}')"
    # Secret creation is checked on the parent. Version access only covers our namespace.
    roles = {"drimitCreateSecret": (["secretmanager.secrets.create"], "None"),
             "drimitVersionAccess": (["secretmanager.versions."+p for p in ("get","add","access","destroy")], condition)}
    existing = {r["name"] for r in cloud("iam","roles","list") or []}
    for key, (permissions, cond) in roles.items():
        name = f"projects/{PROJECT}/roles/{key}"
        if name in existing:
            role = cloud("iam","roles","describe",key)
            require(set(role["includedPermissions"]) == set(permissions) and not role.get("deleted"),
                    "Refusing to reuse an unexpected role: "+name)
        else:
            cloud("iam","roles","create",key,"--title="+key,"--stage=GA","--permissions="+",".join(permissions))
        for i in range(4):
            try:
                # Never print the project IAM policy.
                cloud("projects","add-iam-policy-binding",PROJECT,"--member=serviceAccount:"+email,
                      "--role="+name,"--condition="+cond)
                break
            except subprocess.CalledProcessError:
                if i == 3:
                    raise
                time.sleep(5)
    return email


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()

    def handle_starttag(self, tag, attrs):
        src = dict(attrs).get("src", "")
        if tag == "script" and src.startswith("/_next/static/"):
            self.paths.add(src)


def read(url):
    with urlopen(url,timeout=20) as response:
        return response.read().decode("utf-8")


def verify(url):
    for attempt in range(5):
        try:
            # An unconfigured server returns 200 with available:false. The configured
            # handler must require a Firebase token before any secret access.
            try:
                read(url+"/api/gemini-key")
                raise ValueError("Key endpoint is absent or storage is not configured")
            except HTTPError as exc:
                if exc.code != 401 or not json.loads(exc.read()).get("error"):
                    raise ValueError("Unexpected credential endpoint response") from exc
            assets = Assets()
            assets.feed(read(url+"/"))
            if any("Simpan untuk akun ini" in read(url+p) for p in sorted(assets.paths)):
                return
            raise ValueError("Settings control missing")
        except (ValueError, OSError) as exc:
            if attempt == 4:
                raise RuntimeError("Readiness check failed: "+str(exc)) from exc
            time.sleep(4)


def traffic(region, flag):
    cloud("run","services","update-traffic","drimit","--region="+region,flag)


def rollout(target,region,original,image,identity):
    old = current(original)
    def unchanged():
        latest = describe(region)
        require(latest["metadata"]["resourceVersion"] == original["metadata"]["resourceVersion"]
                and current(latest) == old, "Another deployment changed this service. Stop and recheck.")
    unchanged()
    tag = "check-"+secrets.token_hex(4)
    timeout = max(240,int(original["spec"]["template"]["spec"].get("timeoutSeconds",300)))
    print("Staging without traffic. Previous revision:", old, flush=True)
    cloud("run","services","update","drimit","--region="+region,"--image="+image,
          "--service-account="+identity,"--update-env-vars=DRIMIT_SECRET_PROJECT="+PROJECT,
          "--timeout="+str(timeout),"--no-traffic","--tag="+tag)
    staged = describe(region)
    preview = next(t for t in staged["status"]["traffic"] if t.get("tag")==tag)
    new = preview["revisionName"]
    require(current(staged)==old and new!=old and new==staged["status"]["latestReadyRevisionName"],
            "Unexpected staging revision. Check traffic manually.")
    print("Rollback command:", "gcloud run services update-traffic drimit --project="+PROJECT,
          "--region="+region, "--to-revisions="+old+"=100",flush=True)
    try:
        verify(preview["url"].rstrip("/"))
        before = describe(region)
        require(current(before)==old and before["status"]["latestReadyRevisionName"]==new,
                "Concurrent deployment detected. Traffic not promoted.")
        try:
            was_latest = any(t.get("latestRevision") and t.get("percent")==100 for t in original["spec"].get("traffic",[]))
            traffic(region,"--to-latest" if was_latest else "--to-revisions="+new+"=100")
            require(current(describe(region))==new,"Unexpected active revision.")
            verify(target)
        except BaseException:
            if current(describe(region))==new:
                print("Live check failed. Rolling back.",flush=True)
                traffic(region,"--to-revisions="+old+"=100")
                require(current(describe(region))==old,"Check rollback manually.")
            raise
    finally:
        traffic(region,"--remove-tags="+tag)
    print("Verified",new,target,". Sign in to Settings and test save/refresh. No personal key was read.")


def main(target):
    require(re.fullmatch(r"https://drimit-[a-z0-9.-]+[.]run[.]app",target),"Use the existing HTTPS service URL.")
    tree = subprocess.check_output(["git","rev-parse",RELEASE+"^{tree}"],cwd=ROOT,text=True).strip()
    require(tree==TREE,"Wrong release tree.")
    region, original = find_service(target)
    spec = original["spec"]["template"]["spec"]
    require(len(spec["containers"])==1 and not spec.get("volumes"),"Check sidecars and mounts before changing identity.")
    container = spec["containers"][0]
    require(not container.get("command") and not container.get("args"),"Check custom container entrypoint first.")
    for var in container.get("env",[]):
        require(not var.get("valueFrom"), "Existing secret references need an IAM review before changing identity.")
        if var["name"]=="DRIMIT_SECRET_PROJECT":
            require(var.get("value")==PROJECT, "A separate vault is already configured. Review before proceeding.")
    print("Verified existing service:",PROJECT,region,target,current(original),flush=True)
    number = cloud("projects","describe",PROJECT)["projectNumber"]
    require(str(number).isdigit(),"Missing project number.")
    cloud("services","enable","cloudbuild.googleapis.com","artifactregistry.googleapis.com",
          "secretmanager.googleapis.com","iam.googleapis.com")
    image=build(region)
    identity=configure_identity(number)
    rollout(target,region,original,image,identity)


if __name__=="__main__":
    try:
        main(sys.argv[1].rstrip("/"))
    except (IndexError, KeyError, RuntimeError, subprocess.CalledProcessError, OSError) as exc:
        sys.exit("Deployment stopped. "+str(exc))
