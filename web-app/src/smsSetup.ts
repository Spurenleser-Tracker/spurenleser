import type { Device, SmsStep } from "./types";

export function externalSteps(device: Device): SmsStep[] {
  if (device.setup_steps) return device.setup_steps;
  const legacy = device.setup_sms || [];
  const middle = Math.floor(legacy.length / 2);
  return legacy.map((command, i) => ({
    command, kind: i < middle ? "READ" : i === middle ? "SERVER" : "VERIFY",
  }));
}

export function readImei(reply: string) {
  return reply.trim().match(/^(\d{15})$|\bIMEI\s*[:=]\s*(\d{15})(?!\d)/i)?.slice(1).find(Boolean) || "";
}

export interface ClaimFields { device_id: string; claim_code: string }
export interface Target { host: string; port?: number; apn?: string }
type Reply = "ok" | "wrongReply" | "wrongServer" | "cloudPending" | ClaimFields;

function parameters(text: string) {
  const values = new Map<string,string>();
  for (const match of text.matchAll(/(?:Param\s+ID:\s*(\d+)\s+Value:|(?:^New value |;\s*)(\d+)\s*:)\s*([^;\r\n]*)/gi)) {
    values.set(match[1] || match[2], match[3].trim());
  }
  return values;
}

export function checkReply(step: SmsStep, reply: string, target: Target): Reply {
  const text = reply.trim(), cmd = step.command.trim();
  const verify = step.kind === "VERIFY";
  if (!text || /^(ERR|WARNING|Error while)/i.test(text)) return "wrongReply";
  if (cmd === "GET CLAIM") {
    const m = text.match(/^OK id=([a-f0-9]{12}) claim=(claim_[a-f0-9]{32})$/i);
    return m ? {device_id:m[1], claim_code:m[2]} : "wrongReply";
  }
  if (cmd === "GET CLOUD") {
    if (!/^OK upload=1 status=-?\d+ registered=[01] claimed=[01]$/.test(text)) return "wrongReply";
    return text.includes("registered=0") ? "cloudPending" : text.endsWith("claimed=1") ? "wrongReply" : "ok";
  }
  if (cmd === "UPLOAD NOW") return text === "OK UPLOAD_QUEUED" ? "ok" : "wrongReply";
  if (cmd === "GET NETWORK") {
    const network = text.match(/^OK apn=(\S+) server=(\S+) user=\S+ pass_set=[01]$/);
    if (!network) return "wrongReply";
    return verify && (network[2] !== target.host || (target.apn && network[1] !== target.apn)) ? "wrongServer" : "ok";
  }
  if (cmd.startsWith("SET ")) {
    const count = (cmd.split(" ").length - 1) / 2;
    return /^OK SAVED rev=\d+$/.test(text) || text === `Настройки сохранены. Параметров: ${count}.` ? "ok" : "wrongReply";
  }
  if (/^(get|set)param /.test(cmd)) {
    const writing = cmd.startsWith("set");
    const values = parameters(text);
    const expected = new Map([["2004", target.host], ["2005", String(target.port)], ["2006", "0"]]);
    for (const part of cmd.slice(9).split(";")) {
      const [id, value] = part.split(":");
      const got = values.get(id);
      if (got === undefined || (writing && got !== value)) return "wrongReply";
      if (verify && got.toLowerCase() !== expected.get(id)?.toLowerCase()) return "wrongServer";
    }
    return "ok";
  }
  if (/^(APN|SERVER),/.test(cmd)) return /^(OK|success)$/i.test(text) ? "ok" : "wrongReply";
  if (cmd.startsWith("setconnection ")) return /^set connection data ok$/i.test(text) ? "ok" : "wrongReply";
  const server = cmd === "GPRSSET#" && /\bGPRS\s*[:,]/i.test(text)
    ? text.match(/\bServer\s*[:,]\s*[01]\s*,\s*([^,;\s]+)\s*,\s*(\d{1,5})\s*,\s*([01])(?:[;\s]|$)/i)
    : cmd === "getapn" && /\bAPN:/i.test(text)
      ? text.match(/\bIP1:\s*([^\s;,]+).*?\bPort1:\s*(\d{1,5})\b.*?\bTCP\/UDP:\s*([01])\b/is) : null;
  if (!server) return "wrongReply";
  return verify && (server[1].toLowerCase() !== target.host.toLowerCase() ||
    Number(server[2]) !== target.port || server[3] !== "0") ? "wrongServer" : "ok";
}
