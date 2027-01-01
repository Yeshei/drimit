import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { doc, getDoc } from "firebase/firestore";
import { connect, db, emulator, uid } from "./emulator.mjs";
const hooks = registerHooks({
  resolve(name, context, next) {
    if (context.parentURL?.endsWith("/firestore-studio.ts")) {
      if (name === "./firebase")
        return { shortCircuit: true, url: new URL("./emulator.mjs", import.meta.url).href };
      if (name.startsWith(".")) return next(name + ".ts", context);
    }
    return next(name, context);
  },
});
const api = await import("../src/lib/firestore-studio.ts");
const mock = await import("../src/lib/pipeline/mock-providers.ts");
hooks.deregister();

test("unknown topics have no verified facts or invented engineering claims", () => {
  const pack = mock.mockBuildKnowledgePack({
    title: "Bagaimana pelangi terbentuk?",
    category: "alam",
  });
  assert.deepEqual(pack.verifiedFacts, []);
  assert.match(pack.summaryId, /Belum ada riset/);
});

test("cumulative budget, duration units and zero charges even with a legacy Live flag", () => {
  const settings = {
    ...api.buildShowcaseSeed(uid).providerSettings,
    isMockMode: false,
    hardBudgetCapUsd: 1.1,
  };
  const scenes = Array.from({ length: 6 }, (_, i) => ({
    motionMode: i === 0 ? "i2v" : "still_25d",
    targetDurationMs: 10500,
    sfxCuePrompt: "",
  }));
  const estimate = api.calculatePreFlightCostClient(scenes, settings, "gate_2_to_production", 0.28);
  assert.equal(estimate.estimatedLiveUsd, 1);
  assert.equal(estimate.projectedUsd, 1.28);
  assert.equal(estimate.actualChargedUsd, 0);
  assert.equal(estimate.exceedsCap, true);
  assert.equal(
    api.calculatePreFlightCostClient(scenes, settings, "regenerate", 1.06).exceedsCap,
    false,
  );
});

test("Firestore workflow", { skip: !emulator }, async (t) => {
  const read = async (name, id) => (await getDoc(doc(db, name, id))).data();
  await api.ensureUserWorkspaceSeeded(uid);
  const styleBibleId = api.buildShowcaseSeed(uid).styleBibles[0].id;
  let settings = await read("providerSettings", uid);
  const id = await api.launchProjectFirestore({
    uid,
    customTitle: "Siklus air",
    customCategory: "alam",
    styleBibleId,
    settings,
  });
  const load = async () => ({ id, ...(await read("projects", id)) });
  const advance = (project, gate) => api.advanceGateFirestore({ project, gate, settings });
  const base = await load();
  const scenes = JSON.parse(base.scenesJson);
  await t.test("owner isolation on all four collections", async () => {
    const other = connect(crypto.randomUUID());
    for (const [name, key] of Object.entries({
      projects: id,
      topics: base.topicId,
      styleBibles: styleBibleId,
      providerSettings: uid,
    })) {
      await assert.rejects(getDoc(doc(other, name, key)), { code: "permission-denied" });
    }
  });
  await t.test("independent edits merge, stale same-scene changes conflict", async () => {
    await Promise.all(
      [0, 1].map((i) => api.editSceneFirestore(base, scenes[i].id, { displayText: "Edit " + i })),
    );
    const project = await load();
    assert.deepEqual(
      JSON.parse(project.scenesJson)
        .slice(0, 2)
        .map((s) => s.displayText),
      ["Edit 0", "Edit 1"],
    );
    await assert.rejects(
      api.editSceneFirestore(base, scenes[0].id, { displayText: "stale" }),
      /berubah/,
    );
    await assert.rejects(advance(base, "gate_1"), /berubah/);
    assert.equal(project.targetDurationSec, 51.5);
  });
  await t.test("new hook updates script, narration and caption", async () => {
    await api.editProjectFirestore(await load(), { selectedHook: "Pembuka baru" });
    const p = await load();
    const first = JSON.parse(p.scenesJson)[0];
    assert.equal(first.displayText, p.selectedHook);
    assert.equal(first.ttsText, p.selectedHook);
    assert.match(JSON.parse(p.exportMetadataJson).tiktokCaption, /^Pembuka baru/);
  });
  await t.test("gate order, duplicate approval, pending scenes and project cap", async () => {
    await assert.rejects(advance(await load(), "gate_3"), /berubah/);
    const p = await load();
    await advance(p, "gate_1");
    await assert.rejects(advance(p, "gate_1"), /berubah/);
    const reviewed = await load();
    await assert.rejects(advance(reviewed, "gate_2"), /Setujui/);
    for (const scene of scenes)
      await api.editSceneFirestore(reviewed, scene.id, { approvalStatus: "approved" });
    await api.updateProviderSettingsFirestore(uid, { hardBudgetCapUsd: 2 });
    settings = await read("providerSettings", uid);
    await assert.rejects(advance(await load(), "gate_2"), /batas/);
    assert.equal((await load()).currentStage, "gate_2");
    await api.updateProviderSettingsFirestore(uid, { hardBudgetCapUsd: 5 });
    settings = await read("providerSettings", uid);
    await advance(await load(), "gate_2");
    await advance(await load(), "gate_3");
  });
  await t.test("regeneration reopens review and removes stale export", async () => {
    const done = await load();
    assert.equal(done.currentStage, "done");
    assert.equal(done.actualCostUsd, 0);
    assert.equal((await read("topics", base.topicId)).status, "completed");
    await api.regenerateSceneFirestore(done, scenes[0].id);
    const changed = await load();
    assert.equal(changed.currentStage, "gate_2");
    assert.equal(changed.hasFinalExport, false);
    assert.equal(JSON.parse(changed.scenesJson)[0].approvalStatus, "pending");
    assert.equal((await read("topics", base.topicId)).status, "in_production");
    assert.ok(api.simulatedSpend(changed) > api.simulatedSpend(done));
  });
  await t.test(
    "return to research preserves history and costs, invalidates approvals and checks revision",
    async () => {
      const gate = await load();
      await api.editSceneFirestore(gate, scenes[0].id, { approvalStatus: "approved" });
      await advance(await load(), "gate_2");
      await advance(await load(), "gate_3");
      const done = await load();
      assert.equal(done.currentStage, "done");
      await assert.rejects(api.reopenResearchFirestore(gate), /berubah/);
      await api.reopenResearchFirestore(done);
      const reopened = await load();
      assert.equal(reopened.currentStage, "gate_1");
      assert.equal((await read("topics", base.topicId)).status, "in_production");
      assert.equal(reopened.hasFinalExport, false);
      assert.equal(reopened.hasMasterAnchor, false);
      assert.equal(reopened.hasCover, false);
      assert.equal(reopened.hasVoiceover, false);
      assert.equal(reopened.knowledgePackJson, done.knowledgePackJson);
      assert.equal(api.simulatedSpend(reopened), api.simulatedSpend(done));
      assert.deepEqual(
        JSON.parse(reopened.scenesJson),
        JSON.parse(done.scenesJson).map((scene) => ({ ...scene, approvalStatus: "pending" })),
      );
      await assert.rejects(api.reopenResearchFirestore(reopened), /berubah/);
    },
  );
});

test(
  "reviewed research is applied atomically and script edits require new approval",
  { skip: !emulator },
  async () => {
    const { fixture } = await import("./research-fixture.mjs");
    await api.ensureUserWorkspaceSeeded(uid);
    const settings = (await getDoc(doc(db, "providerSettings", uid))).data();
    const styleBibleId = api.buildShowcaseSeed(uid).styleBibles[0].id;
    const id = await api.launchProjectFirestore({
      uid,
      styleBibleId,
      settings,
      customTitle: "Siklus air",
      customCategory: "alam",
    });
    const load = async () => ({ id, ...(await getDoc(doc(db, "projects", id))).data() });
    const base = await load();
    const approvals = Array(6).fill(true);
    const bad = fixture();
    bad.scenes[0].supported = false;
    await assert.rejects(api.saveResearchFirestore(base, bad, approvals), /bukti/);
    await assert.rejects(api.saveResearchFirestore(base, fixture(), [true]), /keenam/);
    assert.equal((await load()).scenesJson, base.scenesJson);
    await api.saveResearchFirestore(base, fixture(), approvals);
    await assert.rejects(api.saveResearchFirestore(base, fixture(), approvals), /berubah/);
    const saved = await load();
    assert.equal(saved.targetDurationSec, 54);
    assert.equal(JSON.parse(saved.knowledgePackJson).research.sources.length, 2);
    assert.equal(JSON.parse(saved.scenesJson)[0].displayText, fixture().scenes[0].displayText);
    await api.editSceneFirestore(saved, JSON.parse(saved.scenesJson)[0].id, {
      ttsText: "Perubahan narasi",
    });
    const edited = await load();
    await assert.rejects(
      api.advanceGateFirestore({ project: edited, gate: "gate_1", settings }),
      /kembali/,
    );
    await api.saveResearchFirestore(edited, null, approvals);
    const latest = await load();
    assert.equal(JSON.parse(latest.scenesJson)[0].ttsText, "Perubahan narasi");
    await api.advanceGateFirestore({ project: latest, gate: "gate_1", settings });
    assert.equal((await load()).currentStage, "gate_2");
  },
);
