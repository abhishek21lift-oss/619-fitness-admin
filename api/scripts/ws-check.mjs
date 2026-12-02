import { io } from "socket.io-client";

const base = process.env.BASE_URL ?? "https://localhost:8443";
const email = process.env.SMOKE_EMAIL;
const password = process.env.SMOKE_PASSWORD;
if (!email || !password) throw new Error("SMOKE_EMAIL and SMOKE_PASSWORD are required");

const me = await fetch(`${base}/api/v1/auth/me`, { headers: { accept: "application/json" } });
const csrf = (await me.json()).csrfToken;
const anonymous = me.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
const login = await fetch(`${base}/api/v1/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-csrf-token": csrf, cookie: anonymous },
  body: JSON.stringify({ email, password })
});
if (!login.ok) throw new Error(`login failed: ${login.status}`);
const session = login.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");

const socket = io(`${base}/realtime`, {
  path: "/socket.io",
  transports: ["websocket"],
  extraHeaders: { cookie: session },
  rejectUnauthorized: false
});
const timer = setTimeout(() => {
  console.error("no ready event");
  process.exit(1);
}, 10_000);
socket.on("ready", () => {
  clearTimeout(timer);
  socket.close();
  console.log("socket ok");
});
socket.on("connect_error", (error) => {
  clearTimeout(timer);
  console.error(error.message);
  process.exit(1);
});
