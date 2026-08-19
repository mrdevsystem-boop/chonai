import { AiActionsProcessor } from "./ai-actions.processor";
import { AiActionStatus } from "../../database/entities/ai-action.entity";

describe("AiActionsProcessor (§14 idempotency — see the processor's own comment on why attempts:1)", () => {
  let actions: any;
  let toolRegistry: any;
  let metrics: any;
  let processor: AiActionsProcessor;

  beforeEach(() => {
    actions = {
      findOne: jest.fn(),
      save: jest.fn(async (x: unknown) => x),
    };
    toolRegistry = { execute: jest.fn() };
    metrics = { increment: jest.fn() };
    processor = new AiActionsProcessor(actions, toolRegistry, metrics);
  });

  it("executes a CONFIRMED action: EXECUTING -> COMPLETED with a result summary", async () => {
    actions.findOne.mockResolvedValue({ id: "a-1", status: AiActionStatus.CONFIRMED, actionType: "create_task", userId: "u-1", familyId: "fam-1", payload: { title: "X" } });
    toolRegistry.execute.mockResolvedValue('Created task "X" (id t-1).');

    // `save` mutates and returns the SAME object reference each call, so
    // `mock.calls[i][0]` would only ever reflect the FINAL mutated state if
    // read after the fact — capture the primitive `.status` synchronously
    // at call-time instead, to see the real EXECUTING -> COMPLETED sequence.
    const statusSequence: string[] = [];
    actions.save.mockImplementation(async (x: any) => {
      statusSequence.push(x.status);
      return x;
    });

    await processor.process({ data: { actionId: "a-1" } } as any);

    expect(statusSequence).toEqual([AiActionStatus.EXECUTING, AiActionStatus.COMPLETED]);
    expect(actions.save).toHaveBeenLastCalledWith(expect.objectContaining({ resultSummary: expect.stringContaining("Created task") }));
  });

  it("marks the action FAILED (not retried at the queue level) when execution throws", async () => {
    actions.findOne.mockResolvedValue({ id: "a-1", status: AiActionStatus.CONFIRMED, actionType: "create_task", userId: "u-1", familyId: "fam-1", payload: {} });
    toolRegistry.execute.mockRejectedValue(new Error("Not a member of this family"));

    const statusSequence: string[] = [];
    actions.save.mockImplementation(async (x: any) => {
      statusSequence.push(x.status);
      return x;
    });

    await processor.process({ data: { actionId: "a-1" } } as any);

    expect(statusSequence).toEqual([AiActionStatus.EXECUTING, AiActionStatus.FAILED]);
    expect(actions.save).toHaveBeenLastCalledWith(expect.objectContaining({ errorMessage: "Not a member of this family" }));
  });

  it("is idempotent: skips (no-op) if the action is not CONFIRMED, e.g. a duplicate/redelivered job after it already completed", async () => {
    actions.findOne.mockResolvedValue({ id: "a-1", status: AiActionStatus.COMPLETED });
    await processor.process({ data: { actionId: "a-1" } } as any);
    expect(actions.save).not.toHaveBeenCalled();
    expect(toolRegistry.execute).not.toHaveBeenCalled();
  });

  it("is idempotent for a job already stuck in EXECUTING (does not double-execute)", async () => {
    actions.findOne.mockResolvedValue({ id: "a-1", status: AiActionStatus.EXECUTING });
    await processor.process({ data: { actionId: "a-1" } } as any);
    expect(toolRegistry.execute).not.toHaveBeenCalled();
  });

  it("does not throw when the action no longer exists", async () => {
    actions.findOne.mockResolvedValue(null);
    await expect(processor.process({ data: { actionId: "missing" } } as any)).resolves.toBeUndefined();
  });

  it("increments monitoring counters on completed/failed worker events", () => {
    processor.onCompleted();
    expect(metrics.increment).toHaveBeenCalledWith("ai", "completed");
    processor.onFailed({ id: "j-1" } as any, new Error("boom"));
    expect(metrics.increment).toHaveBeenCalledWith("ai", "failed");
  });
});
