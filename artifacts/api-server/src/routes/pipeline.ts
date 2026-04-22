import { Router, type IRouter } from "express";
import {
  RunScenarioBody,
  RunStormBody,
  SendEventBody,
  UpdateConfigBody,
} from "@workspace/api-zod";
import {
  getConfig,
  getTelemetry,
  getTrace,
  listUsers,
  produceEvent,
  resetPipeline,
  runDemoBatch,
  runScenario,
  runStorm,
  updateConfig,
} from "../lib/pipeline";

const router: IRouter = Router();

router.get("/pipeline/telemetry", (_req, res) => {
  res.json(getTelemetry());
});

router.get("/pipeline/users", (_req, res) => {
  res.json(listUsers());
});

router.post("/pipeline/run", (_req, res) => {
  runDemoBatch();
  res.json({ ok: true, message: "Demo batch produced" });
});

router.post("/pipeline/event", (req, res) => {
  const parsed = SendEventBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, message: "Invalid event payload" });
    return;
  }
  produceEvent(parsed.data);
  res.json({ ok: true, message: `Event ${parsed.data.eventId} produced` });
});

router.post("/pipeline/storm", (req, res) => {
  const parsed = RunStormBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, message: "Invalid storm payload" });
    return;
  }
  runStorm(parsed.data);
  res.json({
    ok: true,
    message: `Storm dispatched: ${parsed.data.count} events`,
  });
});

router.post("/pipeline/scenario", (req, res) => {
  const parsed = RunScenarioBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, message: "Invalid scenario payload" });
    return;
  }
  const result = runScenario(parsed.data.name);
  res.json(result);
});

router.get("/pipeline/config", (_req, res) => {
  res.json(getConfig());
});

router.post("/pipeline/config", (req, res) => {
  const parsed = UpdateConfigBody.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, message: "Invalid config payload" });
    return;
  }
  res.json(updateConfig(parsed.data));
});

router.get("/pipeline/trace/:eventId", (req, res) => {
  const trace = getTrace(req.params.eventId);
  if (!trace) {
    res.status(404).json({ ok: false, message: "Trace not found" });
    return;
  }
  res.json(trace);
});

router.post("/pipeline/reset", (_req, res) => {
  resetPipeline();
  res.json({ ok: true, message: "Pipeline reset" });
});

export default router;
