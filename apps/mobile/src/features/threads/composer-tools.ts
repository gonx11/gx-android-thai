import { msg } from "gt-react-native";
import { m } from "../../i18n/messages";
import type { McpGatewayServer } from "@t3tools/contracts";

export function insertToolRequest(
  text: string,
  start: number,
  end: number,
  kind: "skills" | "mcp",
  name: string,
) {
  const before = text.slice(0, start);
  const token = kind === "skills" ? "$" + name : "ใช้ MCP " + name + " เพื่อ";
  const value = before + (before && !/\s$/.test(before) ? " " : "") + token + " ";
  return { value: value + text.slice(end), cursor: value.length };
}

export function pluginState(enabled: boolean, server?: McpGatewayServer) {
  if (!enabled) return "ปิดอยู่ในแชตนี้";
  if (!server) return "เปิดในแชต · ไม่ทราบสถานะบัญชี";
  if (server.unavailable === "runs-locally") return "คำสั่งบนเครื่อง";
  if (server.unavailable === "insecure-address") return "ต้องใช้ HTTPS";
  if (server.unavailable === "labs-off") return m(msg("Gateway is off"));
  if (server.unavailable === "turned-off") return "ปิดในตั้งค่า";
  if (server.signIn === "signed-out") return "ต้องเชื่อมบัญชี";
  if (server.signIn === "unreachable") return "ติดต่อไม่ได้";
  return server.signIn === "signed-in" ? "เชื่อมต่อแล้ว" : "ไม่ต้องเข้าสู่ระบบ";
}
