export interface PreFlightCostEstimate {
  isMockMode: boolean;
  stageAction: "gate_1_to_keyframes" | "gate_2_to_production" | "gate_3_to_export" | "regenerate";
  projectedUsd: number;
  estimatedLiveUsd: number;
  actualChargedUsd: number;
  hardBudgetCapUsd: number;
  exceedsCap: boolean;
  breakdown: Array<{
    label: string;
    quantity: number;
    unitCostUsd: number;
    subtotalLiveUsd: number;
  }>;
}
