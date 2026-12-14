window.__ModuleLoader__.load({ id: "dsh-multi-tenancy", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region rolldown:runtime
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
		key = keys[i];
		if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
			get: ((k) => from[k]).bind(null, key),
			enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
		});
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));

//#endregion
let react = require("react");
react = __toESM(react);
let react_jsx_runtime = require("react/jsx-runtime");
react_jsx_runtime = __toESM(react_jsx_runtime);

//#region src/client/api.ts
const WEB_AUTH_BASE = "/plugins/dsh-multi-tenancy/auth";
const WEB_API_BASE = "/plugins/dsh-multi-tenancy/api";
const WEB_FEEDBACK_BASE = "/plugins/dsh-multi-tenancy/feedback";
const DESKTOP_AUTH_URL = "api/dsh-multi-tenancy/auth";
const DESKTOP_ADMIN_URL = "api/dsh-multi-tenancy/admin";
const TENANT_TOKEN_HEADER = "x-dsh-tenant-token";
const DESKTOP_TOKEN_STORAGE_KEY = "dsh-multi-tenancy:desktop-token";
const AUTH_CHANGED_EVENT = "dsh-multi-tenancy:auth-changed";
function isNonHttpOrigin() {
	if (typeof window === "undefined") return false;
	const proto = window.location?.protocol;
	return proto !== "http:" && proto !== "https:";
}
let resolvedTransport = isNonHttpOrigin() ? "desktop" : null;
let transportProbePromise = null;
function isDesktopClientOrigin() {
	return isNonHttpOrigin();
}
function isDesktopTransport() {
	return resolvedTransport === "desktop";
}
function notifyAuthChanged() {
	if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(AUTH_CHANGED_EVENT));
}
function readStoredDesktopToken() {
	try {
		return typeof window !== "undefined" ? window.localStorage.getItem(DESKTOP_TOKEN_STORAGE_KEY) : null;
	} catch {
		return null;
	}
}
function saveStoredDesktopToken(token) {
	try {
		if (typeof window === "undefined") return;
		if (token) window.localStorage.setItem(DESKTOP_TOKEN_STORAGE_KEY, token);
		else window.localStorage.removeItem(DESKTOP_TOKEN_STORAGE_KEY);
	} catch {}
}
function readInjectedUser() {
	const raw = globalThis.__DSH_TENANT_USER__;
	if (raw && typeof raw === "object" && "id" in raw && "username" in raw) return raw;
	return null;
}
async function rawJsonRequest(url, init, includeDesktopToken = false) {
	const headers = {
		"content-type": "application/json",
		...init?.headers ?? {}
	};
	if (includeDesktopToken) {
		const token = readStoredDesktopToken();
		if (token) headers[TENANT_TOKEN_HEADER] = token;
	}
	const res = await fetch(url, {
		credentials: "same-origin",
		...init,
		headers
	});
	if (!(res.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) throw new Error(`非 JSON 响应 (${res.status})`);
	const data = await res.json();
	if (!res.ok || data.ok === false) throw new Error(data.error ?? `请求失败 (${res.status})`);
	return data;
}
async function resolveTransport() {
	if (resolvedTransport) return resolvedTransport;
	if (transportProbePromise) return transportProbePromise;
	transportProbePromise = (async () => {
		try {
			await rawJsonRequest(`${WEB_AUTH_BASE}/status`, { method: "GET" }, false);
			resolvedTransport = "web";
			return "web";
		} catch {
			resolvedTransport = "desktop";
			return "desktop";
		} finally {
			transportProbePromise = null;
		}
	})();
	return transportProbePromise;
}
async function fetchAuthStatus() {
	if (await resolveTransport() === "desktop") try {
		const data = await rawJsonRequest(`${DESKTOP_AUTH_URL}?action=status`, { method: "GET" }, true);
		if (!data.authenticated) saveStoredDesktopToken(void 0);
		return data;
	} catch {
		if (isNonHttpOrigin()) return {
			enabled: false,
			needsBootstrap: false,
			authenticated: false,
			user: null,
			mode: "desktop",
			desktopUnsupported: true
		};
		throw new Error("无法获取多租户服务状态");
	}
	return rawJsonRequest(`${WEB_AUTH_BASE}/status`, { method: "GET" }, false);
}
async function bootstrapAdmin(input) {
	if (await resolveTransport() === "desktop") {
		const data = await rawJsonRequest(DESKTOP_AUTH_URL, {
			method: "POST",
			body: JSON.stringify({
				action: "bootstrap",
				...input
			})
		}, true);
		if (data.token) saveStoredDesktopToken(data.token);
		notifyAuthChanged();
		return data.user;
	}
	return (await rawJsonRequest(`${WEB_AUTH_BASE}/bootstrap`, {
		method: "POST",
		body: JSON.stringify(input)
	}, false)).user;
}
async function loginWithPassword(username, password) {
	if (await resolveTransport() === "desktop") {
		const data = await rawJsonRequest(DESKTOP_AUTH_URL, {
			method: "POST",
			body: JSON.stringify({
				action: "login",
				username,
				password
			})
		}, true);
		if (data.token) saveStoredDesktopToken(data.token);
		notifyAuthChanged();
		return data.user;
	}
	return (await rawJsonRequest(`${WEB_AUTH_BASE}/login`, {
		method: "POST",
		body: JSON.stringify({
			username,
			password
		})
	}, false)).user;
}
async function fetchCurrentUser() {
	try {
		if (await resolveTransport() === "desktop") return (await rawJsonRequest(`${DESKTOP_AUTH_URL}?action=me`, { method: "GET" }, true)).user;
		return (await rawJsonRequest(`${WEB_AUTH_BASE}/me`, { method: "GET" }, false)).user;
	} catch {
		return readInjectedUser();
	}
}
async function logoutCurrentUser() {
	if (await resolveTransport() === "desktop") {
		try {
			await rawJsonRequest(DESKTOP_AUTH_URL, {
				method: "POST",
				body: JSON.stringify({ action: "logout" })
			}, true);
		} finally {
			saveStoredDesktopToken(void 0);
			notifyAuthChanged();
		}
		return;
	}
	await fetch(`${WEB_AUTH_BASE}/logout`, {
		method: "POST",
		credentials: "same-origin"
	});
	window.location.replace("/login");
}
async function changeMyPassword(currentPassword, newPassword) {
	if (await resolveTransport() === "desktop") {
		const data = await rawJsonRequest(DESKTOP_AUTH_URL, {
			method: "POST",
			body: JSON.stringify({
				action: "change-password",
				currentPassword,
				newPassword
			})
		}, true);
		if (data.token) saveStoredDesktopToken(data.token);
		return;
	}
	await rawJsonRequest(`${WEB_AUTH_BASE}/change-password`, {
		method: "POST",
		body: JSON.stringify({
			currentPassword,
			newPassword
		})
	}, false);
}
async function fetchAdminOverview() {
	if (await resolveTransport() === "desktop") return rawJsonRequest(`${DESKTOP_ADMIN_URL}?action=overview`, { method: "GET" }, true);
	return rawJsonRequest(`${WEB_API_BASE}/overview`, { method: "GET" }, false);
}
async function setMultiTenancyEnabled(enabled) {
	if (await resolveTransport() === "desktop") {
		const res = await rawJsonRequest(DESKTOP_ADMIN_URL, {
			method: "POST",
			body: JSON.stringify({
				action: "set-config",
				enabled
			})
		}, true);
		notifyAuthChanged();
		return res;
	}
	return rawJsonRequest(`${WEB_API_BASE}/config`, {
		method: "POST",
		body: JSON.stringify({ enabled })
	}, false);
}
async function saveLoginPageConfig(patch) {
	if (await resolveTransport() === "desktop") return (await rawJsonRequest(DESKTOP_ADMIN_URL, {
		method: "POST",
		body: JSON.stringify({
			action: "set-login-page",
			loginPage: patch
		})
	}, true)).loginPage;
	return (await rawJsonRequest(`${WEB_API_BASE}/login-page`, {
		method: "POST",
		body: JSON.stringify(patch)
	}, false)).loginPage;
}
async function createTenantUser(input) {
	if (await resolveTransport() === "desktop") return (await rawJsonRequest(DESKTOP_ADMIN_URL, {
		method: "POST",
		body: JSON.stringify({
			action: "create-user",
			user: input
		})
	}, true)).user;
	return (await rawJsonRequest(`${WEB_API_BASE}/users`, {
		method: "POST",
		body: JSON.stringify(input)
	}, false)).user;
}
async function updateTenantUser(userId, patch) {
	if (await resolveTransport() === "desktop") return (await rawJsonRequest(DESKTOP_ADMIN_URL, {
		method: "POST",
		body: JSON.stringify({
			action: "update-user",
			userId,
			patch
		})
	}, true)).user;
	return (await rawJsonRequest(`${WEB_API_BASE}/users/${encodeURIComponent(userId)}`, {
		method: "PATCH",
		body: JSON.stringify(patch)
	}, false)).user;
}
async function revokeTenantUser(userId) {
	if (await resolveTransport() === "desktop") {
		await rawJsonRequest(DESKTOP_ADMIN_URL, {
			method: "POST",
			body: JSON.stringify({
				action: "revoke-user",
				userId
			})
		}, true);
		return;
	}
	await rawJsonRequest(`${WEB_API_BASE}/users/${encodeURIComponent(userId)}/revoke`, { method: "POST" }, false);
}
async function deleteTenantUser(userId) {
	if (await resolveTransport() === "desktop") {
		await rawJsonRequest(DESKTOP_ADMIN_URL, {
			method: "POST",
			body: JSON.stringify({
				action: "delete-user",
				userId
			})
		}, true);
		return;
	}
	await rawJsonRequest(`${WEB_API_BASE}/users/${encodeURIComponent(userId)}`, { method: "DELETE" }, false);
}
async function fetchFeedbackList() {
	const data = await rawJsonRequest(WEB_FEEDBACK_BASE, { method: "GET" }, false);
	return {
		items: data.items ?? [],
		openCount: data.openCount ?? 0
	};
}
async function submitFeedback(input) {
	return (await rawJsonRequest(WEB_FEEDBACK_BASE, {
		method: "POST",
		body: JSON.stringify(input)
	}, false)).item;
}
async function replyFeedback(id, reply) {
	return (await rawJsonRequest(`${WEB_FEEDBACK_BASE}/${encodeURIComponent(id)}/reply`, {
		method: "POST",
		body: JSON.stringify({ reply })
	}, false)).item;
}
async function updateFeedbackStatus(id, status) {
	return (await rawJsonRequest(`${WEB_FEEDBACK_BASE}/${encodeURIComponent(id)}/status`, {
		method: "PATCH",
		body: JSON.stringify({ status })
	}, false)).item;
}

//#endregion
//#region \0dsh-css:src/client/styles.module.css.mjs
const css = ".zrYHWW_panel{flex-direction:column;gap:16px;padding:4px 0 24px;font-size:13px;line-height:1.5;display:flex}.zrYHWW_panel input[type=checkbox],.zrYHWW_workbench input[type=checkbox]{accent-color:var(--dsw-alias-state-business-primary,#4d6bfe);cursor:pointer;width:14px;height:14px}.zrYHWW_headerRow{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;display:flex}.zrYHWW_title{letter-spacing:-.01em;margin:0;font-size:15px;font-weight:600}.zrYHWW_subtitle{color:var(--dsw-alias-label-secondary,inherit);opacity:.72;margin:2px 0 0;font-size:12px}.zrYHWW_card{border:1px solid var(--dsw-alias-border-l3,#8080802e);background:#80808008;border-radius:12px;padding:16px 18px}.zrYHWW_grid{grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;display:grid}.zrYHWW_gridTwo{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;display:grid}@media (width<=720px){.zrYHWW_gridTwo{grid-template-columns:1fr}}.zrYHWW_field{flex-direction:column;gap:5px;display:flex}.zrYHWW_field label{opacity:.82;font-size:12px;font-weight:500}.zrYHWW_input,.zrYHWW_select,.zrYHWW_textarea{border:1px solid var(--dsw-alias-border-l3,#8080803d);height:34px;color:inherit;background:#8080800a;border-radius:8px;outline:none;padding:0 11px;font-size:13px;transition:border-color .15s,box-shadow .15s,background-color .15s}.zrYHWW_input:focus,.zrYHWW_select:focus,.zrYHWW_textarea:focus{border-color:var(--dsw-alias-state-business-primary,#4d6bfe);box-shadow:0 0 0 2px #4d6bfe29}.zrYHWW_textarea{resize:vertical;height:auto;min-height:82px;padding:9px 11px;font-family:inherit;line-height:1.5}.zrYHWW_codeArea{tab-size:2;min-height:200px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;line-height:1.55}.zrYHWW_btnRow{flex-wrap:wrap;align-items:center;gap:8px;display:flex}.zrYHWW_btn{border:1px solid var(--dsw-alias-border-l3,#8080803d);height:30px;color:inherit;cursor:pointer;white-space:nowrap;background:#8080800d;border-radius:8px;justify-content:center;align-items:center;gap:5px;padding:0 11px;font-size:12px;font-weight:500;transition:background-color .15s,border-color .15s,opacity .15s;display:inline-flex}.zrYHWW_btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,#80808021)}.zrYHWW_btn:disabled{opacity:.55;cursor:not-allowed}.zrYHWW_btnGhost{opacity:.82;background:0 0;border-color:#0000;height:26px;padding:0 8px}.zrYHWW_btnGhost:hover:not(:disabled){opacity:1;background:var(--dsw-alias-interactive-bg-hover,#8080801f)}.zrYHWW_btnPrimary{background:var(--dsw-alias-state-business-primary,#4d6bfe);border-color:var(--dsw-alias-state-business-primary,#4d6bfe);color:#fff}.zrYHWW_btnPrimary:hover:not(:disabled){background:#3b59ec;border-color:#3b59ec}.zrYHWW_btnDanger{color:#ef4444;background:#ef44440f;border-color:#ef44444d}.zrYHWW_btnDanger:hover:not(:disabled){background:#ef444424}.zrYHWW_btnStatusOn{color:#22c55e;background:#22c55e14;border-color:#22c55e47}.zrYHWW_btnStatusOn:hover:not(:disabled){background:#22c55e26}.zrYHWW_tableWrap{overflow-x:auto}.zrYHWW_table{border-collapse:collapse;width:100%;font-size:12.5px}.zrYHWW_table th{text-align:left;opacity:.6;border-bottom:1px solid var(--dsw-alias-border-l3,#80808029);white-space:nowrap;padding:10px 12px;font-size:11.5px;font-weight:500}.zrYHWW_table td{text-align:left;border-bottom:1px solid var(--dsw-alias-border-l3,#8080801a);vertical-align:middle;padding:12px}.zrYHWW_table tbody tr:last-child td{border-bottom:none}.zrYHWW_table tbody tr:hover{background:#8080800a}.zrYHWW_badge{color:#6b85ff;white-space:nowrap;background:#4d6bfe24;border-radius:999px;align-items:center;gap:4px;padding:2px 8px;font-size:11px;font-weight:500;display:inline-flex}.zrYHWW_badgeMuted{color:inherit;opacity:.78;background:#80808024}.zrYHWW_badgeSuccess{color:#22c55e;background:#22c55e21}.zrYHWW_badgeDanger{color:#f87171;background:#ef444421}.zrYHWW_badgeWarn{color:#f59e0b;background:#f59e0b24}.zrYHWW_chipRow{flex-wrap:wrap;align-items:center;gap:6px;display:flex}.zrYHWW_miniChip{white-space:nowrap;background:#80808017;border:1px solid #80808024;border-radius:6px;align-items:center;gap:4px;padding:2px 7px;font-size:11px;display:inline-flex}.zrYHWW_dot{border-radius:50%;flex-shrink:0;width:6px;height:6px;display:inline-block}.zrYHWW_dotOk{background:#22c55e}.zrYHWW_dotWarn{background:#f59e0b}.zrYHWW_dotDanger{background:#ef4444}.zrYHWW_dotMuted{background:#8080808c}.zrYHWW_checkGrid{flex-wrap:wrap;gap:8px 14px;margin-top:6px;display:flex}.zrYHWW_checkItem{cursor:pointer;align-items:center;gap:6px;font-size:12.5px;display:inline-flex}.zrYHWW_bannerError{color:#f87171;background:#ef44441a;border:1px solid #ef44443d;border-radius:10px;padding:10px 14px;font-size:12.5px}.zrYHWW_bannerOk{color:#22c55e;background:#22c55e1a;border:1px solid #22c55e3d;border-radius:10px;padding:10px 14px;font-size:12.5px}.zrYHWW_bannerInfo{color:inherit;background:#4d6bfe17;border:1px solid #4d6bfe38;border-radius:10px;padding:10px 14px;font-size:12.5px}.zrYHWW_overlayBackdrop{z-index:9999;backdrop-filter:blur(8px);pointer-events:auto;background:#090b10b8;justify-content:center;align-items:center;padding:20px;display:flex;position:fixed;inset:0}.zrYHWW_overlayCard{background:var(--dsw-alias-bg-base,var(--dsh-surface,#16181d));width:100%;max-width:396px;color:var(--dsw-alias-label-primary,var(--dsh-text,#f3f5f8));border:1px solid var(--dsw-alias-border-l3,#ffffff1f);border-radius:14px;flex-direction:column;gap:14px;padding:24px;display:flex;box-shadow:0 24px 56px #00000073}.zrYHWW_modalCard{background:var(--dsw-alias-bg-base,var(--dsh-surface,#16181d));width:100%;max-width:540px;max-height:86vh;color:var(--dsw-alias-label-primary,inherit);border:1px solid var(--dsw-alias-border-l3,#8080803d);border-radius:14px;flex-direction:column;gap:16px;padding:22px 24px;display:flex;overflow:auto;box-shadow:0 24px 56px #0006}.zrYHWW_settingsAccountRow{border:1px solid var(--dsw-alias-border-l3,#8080802e);background:#80808008;border-radius:12px;flex-wrap:nowrap;justify-content:space-between;align-items:center;gap:14px;padding:13px 16px;display:flex}.zrYHWW_settingsAccountInline{border-top:1px solid var(--dsw-alias-border-l3,#80808024);flex-wrap:nowrap;justify-content:space-between;align-items:center;gap:12px;padding:12px 0 2px;display:flex}.zrYHWW_settingsAccountLeft{flex:1;align-items:center;gap:11px;min-width:0;display:flex}.zrYHWW_workbench{flex-direction:column;width:100%;height:100%;min-height:0;font-size:13px;line-height:1.5;display:flex;overflow:hidden}.zrYHWW_wbHeader{border-bottom:1px solid var(--dsw-alias-border-l3,#80808029);flex-wrap:wrap;flex-shrink:0;justify-content:space-between;align-items:center;gap:14px;padding:12px 22px;display:flex}.zrYHWW_wbHeaderLeft{flex-wrap:wrap;align-items:center;gap:18px;display:flex}.zrYHWW_wbBrand{letter-spacing:-.01em;align-items:center;gap:8px;font-size:14px;font-weight:600;display:inline-flex}.zrYHWW_wbTabs{border:1px solid var(--dsw-alias-border-l3,#8080801f);background:#80808014;border-radius:9px;align-items:center;gap:2px;padding:3px;display:inline-flex}.zrYHWW_wbTab{height:28px;color:inherit;opacity:.7;cursor:pointer;background:0 0;border:none;border-radius:6px;padding:0 12px;font-size:12px;font-weight:500;transition:background-color .15s,color .15s,opacity .15s}.zrYHWW_wbTab:hover{opacity:1;background:#8080801a}.zrYHWW_wbTabActive{opacity:1;background:var(--dsw-alias-button-elevated-fill,#4d6bfe29);color:var(--dsw-alias-label-primary,#7c96ff);font-weight:600;box-shadow:0 1px 2px #00000024}.zrYHWW_wbBody{flex-direction:column;flex:1;gap:16px;min-height:0;padding:20px 22px 28px;display:flex;overflow:auto}.zrYHWW_wbStats{grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;display:grid}@media (width<=900px){.zrYHWW_wbStats{grid-template-columns:repeat(2,minmax(0,1fr))}}.zrYHWW_wbStatCard{border:1px solid var(--dsw-alias-border-l3,#80808029);background:#80808006;border-radius:12px;flex-direction:column;gap:4px;padding:14px 16px;display:flex}.zrYHWW_wbStatLabel{opacity:.62;font-size:11.5px;font-weight:500}.zrYHWW_wbStatValue{letter-spacing:-.02em;font-variant-numeric:tabular-nums;font-size:21px;font-weight:650;line-height:1.25}.zrYHWW_wbStatSub{opacity:.58;font-size:11.5px}.zrYHWW_wbToolbar{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;display:flex}.zrYHWW_wbSearch{border:1px solid var(--dsw-alias-border-l3,#80808038);min-width:220px;height:32px;color:inherit;background:#8080800a;border-radius:8px;outline:none;padding:0 11px;font-size:12.5px}.zrYHWW_wbSearch:focus{border-color:var(--dsw-alias-state-business-primary,#4d6bfe)}.zrYHWW_menuWrap{display:inline-flex;position:relative}.zrYHWW_menuDropdownFixed{background:var(--dsw-alias-bg-base,#1a1d24);border:1px solid var(--dsw-alias-border-l3,#ffffff24);z-index:9000;border-radius:10px;flex-direction:column;gap:2px;min-width:136px;padding:4px;display:flex;position:fixed;box-shadow:0 14px 36px #0000007a}.zrYHWW_pathBtn{max-width:220px;color:inherit;cursor:pointer;text-align:left;background:0 0;border:1px solid #0000;border-radius:6px;align-items:center;gap:5px;padding:3px 7px;transition:background-color .12s,border-color .12s;display:inline-flex}.zrYHWW_pathBtn:hover{border-color:var(--dsw-alias-border-l3,#80808033);background:#8080801a}.zrYHWW_templateBar{background:#4d6bfe0f;border:1px solid #4d6bfe2e;border-radius:10px;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;display:flex}.zrYHWW_trendCard{border:1px solid var(--dsw-alias-border-l3,#80808029);background:#80808006;border-radius:12px;flex-direction:column;gap:10px;padding:14px 16px;display:flex}.zrYHWW_trendBars{align-items:end;gap:6px;height:84px;padding-top:8px;display:grid}.zrYHWW_trendBarCol{flex-direction:column;justify-content:flex-end;align-items:center;gap:5px;min-width:0;height:100%;display:flex}.zrYHWW_trendBarTrack{flex:1;justify-content:center;align-items:flex-end;width:100%;display:flex}.zrYHWW_trendBar{background:#4d6bfeb8;border-radius:4px 4px 2px 2px;width:100%;max-width:26px;min-height:3px;transition:height .2s,background-color .15s}.zrYHWW_trendBarZero{background:#8080802e}.zrYHWW_trendBarCol:hover .zrYHWW_trendBar{background:#6b85ff}.zrYHWW_trendBarLabel{opacity:.56;font-variant-numeric:tabular-nums;white-space:nowrap;font-size:10px}.zrYHWW_menuItem{text-align:left;width:100%;color:inherit;cursor:pointer;background:0 0;border:none;border-radius:6px;padding:6px 10px;font-size:12px;transition:background-color .12s}.zrYHWW_menuItem:hover{background:var(--dsw-alias-interactive-bg-hover,#80808024)}.zrYHWW_menuItemDanger{color:#f87171}.zrYHWW_menuItemDanger:hover{background:#ef444424}.zrYHWW_menuDivider{background:var(--dsw-alias-border-l3,#8080802e);height:1px;margin:3px 6px}.zrYHWW_wbSplit{grid-template-columns:244px minmax(0,1fr);align-items:start;gap:16px;display:grid}@media (width<=860px){.zrYHWW_wbSplit{grid-template-columns:1fr}}.zrYHWW_wbUserList{border:1px solid var(--dsw-alias-border-l3,#8080802e);background:#80808005;border-radius:12px;flex-direction:column;display:flex;overflow:hidden}.zrYHWW_wbUserListHeader{border-bottom:1px solid var(--dsw-alias-border-l3,#80808024);flex-direction:column;gap:8px;padding:12px;display:flex}.zrYHWW_wbUserItem{border:none;border-bottom:1px solid var(--dsw-alias-border-l3,#80808014);color:inherit;text-align:left;cursor:pointer;background:0 0;justify-content:space-between;align-items:center;gap:8px;width:100%;padding:10px 12px;transition:background-color .12s;display:flex}.zrYHWW_wbUserItem:last-child{border-bottom:none}.zrYHWW_wbUserItem:hover{background:#80808012}.zrYHWW_wbUserItemActive{background:#4d6bfe1f}.zrYHWW_wbAvatar{color:#7c96ff;background:#4d6bfe29;border-radius:50%;flex-shrink:0;justify-content:center;align-items:center;width:30px;height:30px;font-size:12px;font-weight:600;display:inline-flex}.zrYHWW_wbDetailCard{border:1px solid var(--dsw-alias-border-l3,#8080802e);background:#80808005;border-radius:12px;flex-direction:column;gap:18px;padding:18px 20px;display:flex}.zrYHWW_wbSection{border-top:1px solid var(--dsw-alias-border-l3,#8080801f);flex-direction:column;gap:10px;padding-top:14px;display:flex}.zrYHWW_wbSectionTitle{margin:0;font-size:13px;font-weight:600}.zrYHWW_switchRow{border:1px solid var(--dsw-alias-border-l3,#80808029);cursor:pointer;background:#80808008;border-radius:10px;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;display:flex}.zrYHWW_switchTrack{background:#80808059;border-radius:999px;flex-shrink:0;width:36px;height:20px;transition:background-color .18s;position:relative}.zrYHWW_switchTrackOn{background:var(--dsw-alias-state-business-primary,#4d6bfe)}.zrYHWW_switchThumb{background:#fff;border-radius:50%;width:16px;height:16px;transition:transform .18s;position:absolute;top:2px;left:2px}.zrYHWW_switchThumbOn{transform:translate(16px)}.zrYHWW_toolGroup{border:1px solid var(--dsw-alias-border-l3,#8080801f);background:#80808006;border-radius:10px;flex-direction:column;gap:8px;padding:12px;display:flex}.zrYHWW_toolGroupTitle{text-transform:uppercase;letter-spacing:.04em;opacity:.6;font-size:11.5px;font-weight:600}.zrYHWW_toolGrid{grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:8px;display:grid}.zrYHWW_toolChip{border:1px solid var(--dsw-alias-border-l3,#80808029);cursor:pointer;background:0 0;border-radius:8px;justify-content:space-between;align-items:center;gap:8px;min-width:0;padding:7px 10px;transition:border-color .14s,background-color .14s;display:flex}.zrYHWW_toolChip:hover{background:#80808012}.zrYHWW_toolChipDenied{background:#ef444414;border-color:#ef44446b}.zrYHWW_toolChipName{text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;overflow:hidden}.zrYHWW_quotaGrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;display:grid}@media (width<=960px){.zrYHWW_quotaGrid{grid-template-columns:1fr}}.zrYHWW_quotaCard{border:1px solid var(--dsw-alias-border-l3,#80808029);background:#80808006;border-radius:10px;flex-direction:column;gap:10px;padding:13px 14px;display:flex}.zrYHWW_wbProgressTrack{background:#8080802e;border-radius:999px;width:100%;height:5px;overflow:hidden}.zrYHWW_wbProgressFill{background:var(--dsw-alias-state-business-primary,#4d6bfe);border-radius:999px;height:100%;transition:width .2s}.zrYHWW_wbProgressWarn{background:#f59e0b}.zrYHWW_wbProgressDanger{background:#ef4444}.zrYHWW_filterPills{flex-wrap:wrap;align-items:center;gap:6px;display:flex}.zrYHWW_filterPill{border:1px solid var(--dsw-alias-border-l3,#80808033);height:26px;color:inherit;opacity:.76;cursor:pointer;background:0 0;border-radius:999px;padding:0 10px;font-size:11.5px;transition:background-color .14s,border-color .14s,opacity .14s}.zrYHWW_filterPill:hover{opacity:1;background:#8080801a}.zrYHWW_filterPillActive{opacity:1;color:#7c96ff;background:#4d6bfe24;border-color:#4d6bfe8c;font-weight:600}.zrYHWW_wbPluginGrid{grid-template-columns:repeat(auto-fill,minmax(255px,1fr));gap:10px;display:grid}.zrYHWW_wbPluginCard{border:1px solid var(--dsw-alias-border-l3,#8080802e);cursor:pointer;background:#80808005;border-radius:10px;justify-content:space-between;align-items:flex-start;gap:10px;padding:11px 13px;transition:border-color .14s,background-color .14s;display:flex}.zrYHWW_wbPluginCard:hover{background:#8080800f}.zrYHWW_wbPluginCardActive{background:#4d6bfe14;border-color:#4d6bfe8c}.zrYHWW_ellipsis{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.zrYHWW_mono{opacity:.68;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11.5px}.zrYHWW_loginConfigSplit{grid-template-columns:minmax(360px,1fr) minmax(380px,1.05fr);align-items:start;gap:18px;display:grid}@media (width<=1040px){.zrYHWW_loginConfigSplit{grid-template-columns:1fr}}.zrYHWW_previewShell{border:1px solid var(--dsw-alias-border-l3,#80808033);background:#0b0d12;border-radius:12px;flex-direction:column;display:flex;position:sticky;top:0;overflow:hidden}.zrYHWW_previewTopBar{border-bottom:1px solid var(--dsw-alias-border-l3,#ffffff1a);background:#ffffff0a;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;font-size:12px;display:flex}.zrYHWW_previewDots{align-items:center;gap:6px;display:inline-flex}.zrYHWW_previewDot{background:#ffffff38;border-radius:50%;width:9px;height:9px}.zrYHWW_previewAddress{opacity:.75;background:#00000040;border-radius:6px;padding:3px 10px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px}.zrYHWW_previewStage{background:#0b1829;width:100%;position:relative;overflow:hidden}.zrYHWW_previewFrameDesktop{transform-origin:0 0;background:#0b1829;border:none;display:block}.zrYHWW_previewFrame{background:#0b1829;border:none;width:100%;height:600px;display:block}.zrYHWW_selectorTable{border-collapse:collapse;width:100%;font-size:11.5px}.zrYHWW_selectorTable th,.zrYHWW_selectorTable td{text-align:left;border-bottom:1px solid var(--dsw-alias-border-l3,#8080801f);padding:6px 8px}.zrYHWW_selectorTable tr:last-child td{border-bottom:none}.zrYHWW_fbTabBadge{color:#fff;background:#e11d48;border-radius:999px;justify-content:center;align-items:center;min-width:17px;height:17px;margin-left:6px;padding:0 5px;font-size:10.5px;font-weight:600;line-height:1;display:inline-flex}.zrYHWW_fbSplit{grid-template-columns:minmax(280px,360px) minmax(0,1fr);align-items:start;gap:16px;display:grid}@media (width<=960px){.zrYHWW_fbSplit{grid-template-columns:1fr}}.zrYHWW_fbListHeader{border-bottom:1px solid var(--dsw-alias-border-l3,#80808029);justify-content:space-between;align-items:center;padding:12px 14px;font-size:13px;display:flex}.zrYHWW_fbList{flex-direction:column;max-height:560px;display:flex;overflow-y:auto}.zrYHWW_fbListItem{text-align:left;border:none;border-bottom:1px solid var(--dsw-alias-border-l3,#8080801f);width:100%;color:inherit;cursor:pointer;background:0 0;flex-direction:column;gap:6px;padding:12px 14px;transition:background-color .12s;display:flex}.zrYHWW_fbListItem:last-child{border-bottom:none}.zrYHWW_fbListItem:hover{background:#8080800f}.zrYHWW_fbListItemActive{background:#4d6bfe1a}.zrYHWW_fbListRowTop{justify-content:space-between;align-items:center;gap:8px;display:flex}.zrYHWW_fbListTitle{text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600;overflow:hidden}.zrYHWW_fbListRowMeta{opacity:.68;flex-wrap:wrap;gap:5px;font-size:11.5px;display:flex}.zrYHWW_fbStatusBadge{border-radius:999px;flex-shrink:0;align-items:center;padding:2px 8px;font-size:11px;font-weight:600;display:inline-flex}.zrYHWW_fbStatusOpen{color:#d97706;background:#f59e0b29}.zrYHWW_fbStatusReplied{color:#059669;background:#10b98129}.zrYHWW_fbStatusClosed{color:#64748b;background:#94a3b833}.zrYHWW_fbEmpty{text-align:center;opacity:.65;padding:36px 16px;font-size:12.5px}.zrYHWW_fbDetail{flex-direction:column;gap:14px;display:flex}.zrYHWW_fbContentBox{border:1px solid var(--dsw-alias-border-l3,#80808024);white-space:pre-wrap;word-break:break-word;background:#8080800f;border-radius:8px;padding:12px 14px;font-size:13px;line-height:1.65}.zrYHWW_fbThumbGrid{flex-wrap:wrap;gap:10px;display:flex}.zrYHWW_fbThumbItem{border:1px solid var(--dsw-alias-border-l3,#80808038);background:#00000014;border-radius:8px;width:96px;height:96px;position:relative;overflow:hidden}.zrYHWW_fbThumbImg{object-fit:cover;cursor:zoom-in;width:100%;height:100%;display:block}.zrYHWW_fbThumbRemove{color:#fff;cursor:pointer;background:#0f172ac7;border:none;border-radius:50%;justify-content:center;align-items:center;width:20px;height:20px;font-size:13px;line-height:1;display:inline-flex;position:absolute;top:4px;right:4px}.zrYHWW_fbReplyBox{background:#10b98114;border:1px solid #10b9813d;border-radius:8px;flex-direction:column;gap:6px;padding:12px 14px;display:flex}.zrYHWW_fbReplyHeader{justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;display:flex}.zrYHWW_fbReplyText{white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:1.65}.zrYHWW_fbLightbox{z-index:9999;background:#000c;justify-content:center;align-items:center;padding:24px;display:flex;position:fixed;inset:0}.zrYHWW_fbLightboxImg{object-fit:contain;border-radius:8px;max-width:92vw;max-height:88vh;box-shadow:0 20px 60px #0009}.zrYHWW_fbLightboxClose{color:#fff;cursor:pointer;background:#ffffff29;border:none;border-radius:50%;justify-content:center;align-items:center;width:36px;height:36px;font-size:22px;display:inline-flex;position:fixed;top:20px;right:24px}";
const tagId = "dsh-multi-tenancy/styles.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "dsh-multi-tenancy";
	tag.dataset.pluginCss = tagId;
	tag.textContent = css;
	document.head.appendChild(tag);
}
var styles_module_css_default = {
	"fbStatusBadge": "zrYHWW_fbStatusBadge",
	"grid": "zrYHWW_grid",
	"subtitle": "zrYHWW_subtitle",
	"btn": "zrYHWW_btn",
	"field": "zrYHWW_field",
	"fbStatusOpen": "zrYHWW_fbStatusOpen",
	"table": "zrYHWW_table",
	"badgeWarn": "zrYHWW_badgeWarn",
	"trendBarCol": "zrYHWW_trendBarCol",
	"bannerInfo": "zrYHWW_bannerInfo",
	"fbList": "zrYHWW_fbList",
	"headerRow": "zrYHWW_headerRow",
	"wbPluginGrid": "zrYHWW_wbPluginGrid",
	"wbProgressDanger": "zrYHWW_wbProgressDanger",
	"wbStatLabel": "zrYHWW_wbStatLabel",
	"fbThumbImg": "zrYHWW_fbThumbImg",
	"fbReplyHeader": "zrYHWW_fbReplyHeader",
	"fbLightboxClose": "zrYHWW_fbLightboxClose",
	"wbProgressWarn": "zrYHWW_wbProgressWarn",
	"menuDivider": "zrYHWW_menuDivider",
	"btnStatusOn": "zrYHWW_btnStatusOn",
	"switchThumb": "zrYHWW_switchThumb",
	"dot": "zrYHWW_dot",
	"wbSection": "zrYHWW_wbSection",
	"switchTrackOn": "zrYHWW_switchTrackOn",
	"wbUserItemActive": "zrYHWW_wbUserItemActive",
	"tableWrap": "zrYHWW_tableWrap",
	"gridTwo": "zrYHWW_gridTwo",
	"wbTabs": "zrYHWW_wbTabs",
	"menuWrap": "zrYHWW_menuWrap",
	"trendBarTrack": "zrYHWW_trendBarTrack",
	"checkGrid": "zrYHWW_checkGrid",
	"filterPill": "zrYHWW_filterPill",
	"badgeMuted": "zrYHWW_badgeMuted",
	"wbPluginCardActive": "zrYHWW_wbPluginCardActive",
	"filterPillActive": "zrYHWW_filterPillActive",
	"fbListItemActive": "zrYHWW_fbListItemActive",
	"fbListRowTop": "zrYHWW_fbListRowTop",
	"fbTabBadge": "zrYHWW_fbTabBadge",
	"fbThumbItem": "zrYHWW_fbThumbItem",
	"fbLightbox": "zrYHWW_fbLightbox",
	"codeArea": "zrYHWW_codeArea",
	"chipRow": "zrYHWW_chipRow",
	"settingsAccountInline": "zrYHWW_settingsAccountInline",
	"quotaCard": "zrYHWW_quotaCard",
	"settingsAccountLeft": "zrYHWW_settingsAccountLeft",
	"wbToolbar": "zrYHWW_wbToolbar",
	"wbUserList": "zrYHWW_wbUserList",
	"fbListHeader": "zrYHWW_fbListHeader",
	"menuDropdownFixed": "zrYHWW_menuDropdownFixed",
	"previewStage": "zrYHWW_previewStage",
	"wbStatCard": "zrYHWW_wbStatCard",
	"workbench": "zrYHWW_workbench",
	"select": "zrYHWW_select",
	"wbSplit": "zrYHWW_wbSplit",
	"badge": "zrYHWW_badge",
	"btnDanger": "zrYHWW_btnDanger",
	"wbAvatar": "zrYHWW_wbAvatar",
	"miniChip": "zrYHWW_miniChip",
	"wbTabActive": "zrYHWW_wbTabActive",
	"toolChip": "zrYHWW_toolChip",
	"fbContentBox": "zrYHWW_fbContentBox",
	"fbStatusReplied": "zrYHWW_fbStatusReplied",
	"title": "zrYHWW_title",
	"modalCard": "zrYHWW_modalCard",
	"panel": "zrYHWW_panel",
	"previewShell": "zrYHWW_previewShell",
	"textarea": "zrYHWW_textarea",
	"previewAddress": "zrYHWW_previewAddress",
	"btnPrimary": "zrYHWW_btnPrimary",
	"fbListRowMeta": "zrYHWW_fbListRowMeta",
	"overlayCard": "zrYHWW_overlayCard",
	"previewFrameDesktop": "zrYHWW_previewFrameDesktop",
	"fbEmpty": "zrYHWW_fbEmpty",
	"previewTopBar": "zrYHWW_previewTopBar",
	"input": "zrYHWW_input",
	"trendBarZero": "zrYHWW_trendBarZero",
	"wbUserItem": "zrYHWW_wbUserItem",
	"wbProgressFill": "zrYHWW_wbProgressFill",
	"previewDots": "zrYHWW_previewDots",
	"fbListItem": "zrYHWW_fbListItem",
	"dotDanger": "zrYHWW_dotDanger",
	"bannerError": "zrYHWW_bannerError",
	"mono": "zrYHWW_mono",
	"fbDetail": "zrYHWW_fbDetail",
	"fbSplit": "zrYHWW_fbSplit",
	"fbThumbRemove": "zrYHWW_fbThumbRemove",
	"badgeDanger": "zrYHWW_badgeDanger",
	"fbReplyBox": "zrYHWW_fbReplyBox",
	"wbStatSub": "zrYHWW_wbStatSub",
	"badgeSuccess": "zrYHWW_badgeSuccess",
	"wbStats": "zrYHWW_wbStats",
	"switchThumbOn": "zrYHWW_switchThumbOn",
	"trendBars": "zrYHWW_trendBars",
	"pathBtn": "zrYHWW_pathBtn",
	"switchRow": "zrYHWW_switchRow",
	"wbSearch": "zrYHWW_wbSearch",
	"loginConfigSplit": "zrYHWW_loginConfigSplit",
	"wbDetailCard": "zrYHWW_wbDetailCard",
	"wbSectionTitle": "zrYHWW_wbSectionTitle",
	"switchTrack": "zrYHWW_switchTrack",
	"wbPluginCard": "zrYHWW_wbPluginCard",
	"toolGroup": "zrYHWW_toolGroup",
	"checkItem": "zrYHWW_checkItem",
	"fbLightboxImg": "zrYHWW_fbLightboxImg",
	"trendCard": "zrYHWW_trendCard",
	"wbStatValue": "zrYHWW_wbStatValue",
	"selectorTable": "zrYHWW_selectorTable",
	"wbProgressTrack": "zrYHWW_wbProgressTrack",
	"dotWarn": "zrYHWW_dotWarn",
	"ellipsis": "zrYHWW_ellipsis",
	"menuItem": "zrYHWW_menuItem",
	"wbHeaderLeft": "zrYHWW_wbHeaderLeft",
	"trendBarLabel": "zrYHWW_trendBarLabel",
	"dotMuted": "zrYHWW_dotMuted",
	"menuItemDanger": "zrYHWW_menuItemDanger",
	"fbThumbGrid": "zrYHWW_fbThumbGrid",
	"btnRow": "zrYHWW_btnRow",
	"dotOk": "zrYHWW_dotOk",
	"toolChipName": "zrYHWW_toolChipName",
	"btnGhost": "zrYHWW_btnGhost",
	"bannerOk": "zrYHWW_bannerOk",
	"toolGroupTitle": "zrYHWW_toolGroupTitle",
	"fbStatusClosed": "zrYHWW_fbStatusClosed",
	"filterPills": "zrYHWW_filterPills",
	"previewDot": "zrYHWW_previewDot",
	"wbUserListHeader": "zrYHWW_wbUserListHeader",
	"settingsAccountRow": "zrYHWW_settingsAccountRow",
	"wbHeader": "zrYHWW_wbHeader",
	"wbBrand": "zrYHWW_wbBrand",
	"fbReplyText": "zrYHWW_fbReplyText",
	"card": "zrYHWW_card",
	"overlayBackdrop": "zrYHWW_overlayBackdrop",
	"wbBody": "zrYHWW_wbBody",
	"toolChipDenied": "zrYHWW_toolChipDenied",
	"previewFrame": "zrYHWW_previewFrame",
	"wbTab": "zrYHWW_wbTab",
	"trendBar": "zrYHWW_trendBar",
	"toolGrid": "zrYHWW_toolGrid",
	"quotaGrid": "zrYHWW_quotaGrid",
	"templateBar": "zrYHWW_templateBar",
	"fbListTitle": "zrYHWW_fbListTitle"
};

//#endregion
//#region src/client/DesktopUnsupportedNotice.tsx
function DesktopUnsupportedNotice(props) {
	if (props.compact) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.settingsAccountInline,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: { minWidth: 0 },
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
				style: { fontSize: 13 },
				children: "多租户权限管控（Desktop 模式已休眠）"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
				className: styles_module_css_default.subtitle,
				children: [
					"当前为 DSH Desktop 单机客户端，本插件已自动休眠且不会拦截任何连接。多租户功能仅适用于",
					" ",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: "dsh web" }),
					" 服务端部署。"
				]
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeMuted}`,
			children: "仅限 Web"
		})]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.card,
		style: { maxWidth: 640 },
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 12,
					marginBottom: 10
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					className: styles_module_css_default.title,
					style: { margin: 0 },
					children: "多租户权限管控 · Desktop 单机模式已自动休眠"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeMuted}`,
					children: "仅适用于 Web"
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				style: {
					marginBottom: 14,
					lineHeight: 1.6
				},
				children: "DSH Desktop 是面向本机单人的桌面客户端，不存在多人远程访问与多租户隔离边界。为避免影响 Desktop 正常启动与使用，本插件已自动进入安全休眠状态，所有登录拦截、工作区隔离、工具及模型配额守卫均未启用。"
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.bannerOk,
				style: {
					marginBottom: 14,
					lineHeight: 1.6
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "如何使用多租户功能？" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("br", {}),
					"请在服务器或内网主机上通过 ",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: "web" }),
					" profile 安装并启动 DSH Web 服务端：",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("br", {}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: "dsh plugin --profile web add dsh-multi-tenancy" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("br", {}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: "dsh web --host 127.0.0.1 --port 3080" })
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
				className: styles_module_css_default.subtitle,
				style: { margin: 0 },
				children: [
					"提示：如果你不需要在 Desktop 中保留此插件，可在 DSH 插件管理中安全卸载或禁用，不影响 ",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: "web" }),
					" ",
					"profile 中的多租户配置与用户数据。"
				]
			})
		]
	});
}

//#endregion
//#region src/client/UserBadge.tsx
/**
* 嵌入 DSH 原生设置页（通用设置 / 账号与多租户）的当前登录账号行组件，
* 提供账号信息展示、修改密码与退出登录，不再占用侧边栏左下角空间。
*/
function AccountSettingsCard(props = {}) {
	const [loadedUser, setLoadedUser] = (0, react.useState)(() => props.user !== void 0 ? props.user : readInjectedUser());
	const [showPwdModal, setShowPwdModal] = (0, react.useState)(false);
	const [currentPassword, setCurrentPassword] = (0, react.useState)("");
	const [newPassword, setNewPassword] = (0, react.useState)("");
	const [confirmPassword, setConfirmPassword] = (0, react.useState)("");
	const [pwdError, setPwdError] = (0, react.useState)(null);
	const [pwdNotice, setPwdNotice] = (0, react.useState)(null);
	const [changing, setChanging] = (0, react.useState)(false);
	const refreshUser = (0, react.useCallback)(() => {
		if (props.user !== void 0) return;
		fetchCurrentUser().then((loaded) => {
			setLoadedUser(loaded);
		});
	}, [props.user]);
	(0, react.useEffect)(() => {
		if (props.user !== void 0) {
			setLoadedUser(props.user);
			return;
		}
		refreshUser();
		window.addEventListener(AUTH_CHANGED_EVENT, refreshUser);
		return () => {
			window.removeEventListener(AUTH_CHANGED_EVENT, refreshUser);
		};
	}, [props.user, refreshUser]);
	const user = props.user !== void 0 ? props.user : loadedUser;
	if (!user) return null;
	const openPwdModal = () => {
		setCurrentPassword("");
		setNewPassword("");
		setConfirmPassword("");
		setPwdError(null);
		setPwdNotice(null);
		setShowPwdModal(true);
	};
	const handleChangePassword = async (e) => {
		e.preventDefault();
		if (newPassword.length < 6) {
			setPwdError("新密码长度不能少于 6 位");
			return;
		}
		if (newPassword !== confirmPassword) {
			setPwdError("两次输入的新密码不一致");
			return;
		}
		setChanging(true);
		setPwdError(null);
		setPwdNotice(null);
		try {
			await changeMyPassword(currentPassword, newPassword);
			setPwdNotice("密码修改成功，旧设备登录态已自动吊销。");
			setCurrentPassword("");
			setNewPassword("");
			setConfirmPassword("");
		} catch (err) {
			setPwdError(err instanceof Error ? err.message : "修改密码失败");
		} finally {
			setChanging(false);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: props.variant === "inline" ? styles_module_css_default.settingsAccountInline : styles_module_css_default.settingsAccountRow,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.settingsAccountLeft,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: styles_module_css_default.wbAvatar,
				children: (user.displayName || user.username).slice(0, 1).toUpperCase()
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					minWidth: 0,
					flex: 1
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 7,
						flexWrap: "nowrap"
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
						className: styles_module_css_default.ellipsis,
						style: { fontSize: 13.5 },
						children: user.displayName
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: `${styles_module_css_default.badge} ${user.role === "admin" ? "" : styles_module_css_default.badgeMuted}`,
						children: user.role === "admin" ? "管理员" : "子用户"
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: `${styles_module_css_default.subtitle} ${styles_module_css_default.ellipsis}`,
					children: props.description ?? `账号：${user.username}`
				})]
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.btnRow,
			style: {
				flexWrap: "nowrap",
				flexShrink: 0
			},
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: styles_module_css_default.btn,
				onClick: openPwdModal,
				disabled: changing,
				children: "修改密码"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: `${styles_module_css_default.btn} ${styles_module_css_default.btnDanger}`,
				onClick: () => void logoutCurrentUser(),
				children: "退出登录"
			})]
		})]
	}), showPwdModal && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.overlayBackdrop,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
			className: styles_module_css_default.overlayCard,
			onSubmit: (e) => void handleChangePassword(e),
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.headerRow,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						className: styles_module_css_default.title,
						children: "修改登录密码"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.btn} ${styles_module_css_default.btnGhost}`,
						onClick: () => setShowPwdModal(false),
						children: "关闭"
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
					className: styles_module_css_default.subtitle,
					children: [
						"当前账号：",
						user.displayName,
						" (",
						user.username,
						")"
					]
				}),
				pwdError && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.bannerError,
					children: pwdError
				}),
				pwdNotice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.bannerOk,
					children: pwdNotice
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.field,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "当前密码" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						className: styles_module_css_default.input,
						type: "password",
						value: currentPassword,
						onChange: (e) => setCurrentPassword(e.target.value),
						required: true,
						autoFocus: true
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.field,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "新密码（至少 6 位）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						className: styles_module_css_default.input,
						type: "password",
						value: newPassword,
						onChange: (e) => setNewPassword(e.target.value),
						required: true,
						minLength: 6
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.field,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "确认新密码" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						className: styles_module_css_default.input,
						type: "password",
						value: confirmPassword,
						onChange: (e) => setConfirmPassword(e.target.value),
						required: true,
						minLength: 6
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.btnRow,
					style: { justifyContent: "flex-end" },
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: styles_module_css_default.btn,
						onClick: () => setShowPwdModal(false),
						children: "取消"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "submit",
						className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
						disabled: changing,
						children: changing ? "保存中…" : "确认修改"
					})]
				})
			]
		})
	})] });
}

//#endregion
//#region src/client/AdminPanel.tsx
function formatCompact$1(n) {
	if (!Number.isFinite(n) || n <= 0) return "0";
	if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
	if (n >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
	return String(n);
}
/**
* DSH 原生「设置 → 账号与多租户」精简面板：
* - 未初始化 / 未登录时提供初始化与登录入口（兼容 Desktop 与 Web）
* - 已登录时提供当前账号信息、改密、退出、全局多租户开关与核心指标摘要
* - 完整的成员、权限、额度、插件、登录页配置与安全审计均收敛在左侧宽屏「多租户控制台」中
*/
function AdminPanel() {
	const [authStatus, setAuthStatus] = (0, react.useState)(null);
	const [overview, setOverview] = (0, react.useState)(null);
	const [loading, setLoading] = (0, react.useState)(true);
	const [submitting, setSubmitting] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)(null);
	const [notice, setNotice] = (0, react.useState)(null);
	const [initUsername, setInitUsername] = (0, react.useState)("admin");
	const [initDisplayName, setInitDisplayName] = (0, react.useState)("系统管理员");
	const [initPassword, setInitPassword] = (0, react.useState)("");
	const [initConfirm, setInitConfirm] = (0, react.useState)("");
	const load = (0, react.useCallback)(async () => {
		setLoading(true);
		setError(null);
		try {
			const status = await fetchAuthStatus();
			setAuthStatus(status);
			if (status.authenticated && status.user?.role === "admin") setOverview(await fetchAdminOverview());
			else setOverview(null);
		} catch (err) {
			setError(err instanceof Error ? err.message : "加载多租户状态失败");
		} finally {
			setLoading(false);
		}
	}, []);
	(0, react.useEffect)(() => {
		load();
		const onAuthChanged = () => {
			load();
		};
		window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
		return () => {
			window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
		};
	}, [load]);
	const handleBootstrap = async (e) => {
		e.preventDefault();
		if (initPassword !== initConfirm) {
			setError("两次输入的密码不一致");
			return;
		}
		setSubmitting(true);
		setError(null);
		try {
			await bootstrapAdmin({
				username: initUsername.trim(),
				password: initPassword,
				displayName: initDisplayName.trim() || "系统管理员"
			});
			setNotice("管理员账号初始化成功");
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "初始化失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleInlineLogin = async (e) => {
		e.preventDefault();
		setSubmitting(true);
		setError(null);
		try {
			await loginWithPassword(initUsername.trim(), initPassword);
			if (isDesktopTransport()) {
				setInitPassword("");
				setSubmitting(false);
				await load();
			} else window.location.reload();
		} catch (err) {
			setError(err instanceof Error ? err.message : "登录失败");
			setSubmitting(false);
		}
	};
	const handleToggleEnabled = async (nextEnabled) => {
		if (!nextEnabled && !window.confirm("确认暂停多租户权限隔离？暂停后将不再强制登录校验。")) return;
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			await setMultiTenancyEnabled(nextEnabled);
			setNotice(nextEnabled ? "多租户权限隔离已启用" : "已暂停多租户权限拦截");
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "切换启用状态失败");
		} finally {
			setSubmitting(false);
		}
	};
	if (loading && !authStatus) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.panel,
		children: "正在加载账号与多租户状态…"
	});
	if (authStatus?.desktopUnsupported) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.panel,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DesktopUnsupportedNotice, {})
	});
	if (authStatus?.needsBootstrap) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.panel,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: styles_module_css_default.title,
				children: "多租户权限管控 · 首次初始化"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "尚未创建管理员账号。初始化完成前不会拦截现有连接；创建管理员后，系统将启用账号密码登录与会话隔离。"
			})] }),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: error
			}),
			notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerOk,
				children: notice
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: styles_module_css_default.card,
				onSubmit: (e) => void handleBootstrap(e),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.gridTwo,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "管理员用户名 *" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: initUsername,
								onChange: (e) => setInitUsername(e.target.value),
								required: true,
								minLength: 2
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "显示名称" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: initDisplayName,
								onChange: (e) => setInitDisplayName(e.target.value)
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "密码 * (至少 6 位)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								type: "password",
								value: initPassword,
								onChange: (e) => setInitPassword(e.target.value),
								required: true,
								minLength: 6
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "确认密码 *" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								type: "password",
								value: initConfirm,
								onChange: (e) => setInitConfirm(e.target.value),
								required: true,
								minLength: 6
							})]
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.btnRow,
					style: { marginTop: 14 },
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "submit",
						className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
						disabled: submitting,
						children: submitting ? "初始化中…" : "创建管理员并启用多租户"
					})
				})]
			})
		]
	});
	if (!authStatus?.authenticated) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.panel,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
				className: styles_module_css_default.title,
				children: "多租户账号登录"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "请输入账号密码以登录当前多租户实例。"
			})] }),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: error
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: styles_module_css_default.card,
				onSubmit: (e) => void handleInlineLogin(e),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.gridTwo,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "用户名" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							className: styles_module_css_default.input,
							value: initUsername,
							onChange: (e) => setInitUsername(e.target.value),
							required: true
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "密码" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							className: styles_module_css_default.input,
							type: "password",
							value: initPassword,
							onChange: (e) => setInitPassword(e.target.value),
							required: true
						})]
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.btnRow,
					style: { marginTop: 14 },
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "submit",
						className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
						disabled: submitting,
						children: submitting ? "登录中…" : "登录"
					})
				})]
			})
		]
	});
	if (authStatus.user?.role !== "admin") {
		const me = authStatus.user;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.panel,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountSettingsCard, { user: me }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.card,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
						style: {
							display: "block",
							marginBottom: 8
						},
						children: "当前账号配额与权限"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.chipRow,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: styles_module_css_default.miniChip,
								children: ["Shell：", me?.allowShell ? "允许" : "禁用"]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: styles_module_css_default.miniChip,
								children: ["模型：", !me || me.allowedModels.length === 0 ? "全部可用" : `${me.allowedModels.length} 个白名单`]
							}),
							me && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: styles_module_css_default.miniChip,
								children: ["知识库：", (me.allowedKnowledgeBases?.length ?? 0) === 0 ? "未授权" : `${me.allowedKnowledgeBases?.length ?? 0} 个空间`]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: styles_module_css_default.miniChip,
								children: ["日请求：", me?.quota.dailyRequests ? `${me.quota.dailyRequests} 次` : "不限"]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: styles_module_css_default.miniChip,
								children: ["月 Token：", me?.quota.monthlyTokens ? formatCompact$1(me.quota.monthlyTokens) : "不限"]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: styles_module_css_default.subtitle,
						style: { marginTop: 10 },
						children: "普通子用户无权修改全局多租户配置，如需调整模型、配额或插件范围，请联系系统管理员。"
					})
				]
			})]
		});
	}
	const users = overview?.users ?? [];
	const todayRequests = users.reduce((sum, u) => sum + (u.usage?.daily.requests ?? 0), 0);
	const monthlyTokens = users.reduce((sum, u) => sum + (u.usage?.monthlyTokens ?? 0), 0);
	const enabled = overview?.config.enabled ?? false;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.panel,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountSettingsCard, { user: authStatus.user }),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: error
			}),
			notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerOk,
				children: notice
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.card,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.headerRow,
					style: { flexWrap: "nowrap" },
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: { minWidth: 0 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								alignItems: "center",
								gap: 8
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
								style: { fontSize: 13.5 },
								children: "多租户全局权限隔离"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: `${styles_module_css_default.badge} ${enabled ? styles_module_css_default.badgeSuccess : styles_module_css_default.badgeDanger}`,
								children: enabled ? "已启用" : "已暂停"
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: styles_module_css_default.subtitle,
							children: enabled ? "已开启账号登录、工作区隔离、工具拦截与 API 配额管控。" : "当前处于暂停状态，子用户将继承管理员权限。生产环境请保持开启。"
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.btn} ${enabled ? "" : styles_module_css_default.btnPrimary}`,
						style: { flexShrink: 0 },
						onClick: () => void handleToggleEnabled(!enabled),
						disabled: submitting,
						children: enabled ? "暂停隔离" : "立即启用"
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.grid,
					style: { marginTop: 14 },
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbStatCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatLabel,
									children: "成员总数"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatValue,
									children: users.length
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: styles_module_css_default.wbStatSub,
									children: [
										"启用 ",
										users.filter((u) => !u.disabled).length,
										" 人"
									]
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbStatCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatLabel,
									children: "今日调用"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: styles_module_css_default.wbStatValue,
									children: [formatCompact$1(todayRequests), " 次"]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: styles_module_css_default.wbStatSub,
									children: [
										"本月 ",
										formatCompact$1(monthlyTokens),
										" tok"
									]
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbStatCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatLabel,
									children: "可分配资源"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: styles_module_css_default.wbStatValue,
									children: [
										overview?.models.length ?? 0,
										" / ",
										overview?.plugins.length ?? 0
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatSub,
									children: "模型数 / 插件数"
								})
							]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.bannerInfo,
				children: [
					"成员管理、权限模板、API 白名单、登录页自定义 CSS 及安全审计日志已集中至左侧导航栏的",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "「多租户控制台」" }),
					"宽屏工作台，关闭此设置弹窗后即可直接使用。"
				]
			})
		]
	});
}

//#endregion
//#region src/client/LoginOverlay.tsx
/**
* 挂载在 `shell.overlay`：
* 当多租户已启用且管理员已初始化，但当前桌面端/Web 窗口尚未登录多租户账号时，
* 弹出模态登录框（避免 Desktop 端因不自动跳转 /login 而出现 401 卡死）。
*/
function LoginOverlay() {
	const [status, setStatus] = (0, react.useState)(null);
	const [username, setUsername] = (0, react.useState)("");
	const [password, setPassword] = (0, react.useState)("");
	const [error, setError] = (0, react.useState)(null);
	const [submitting, setSubmitting] = (0, react.useState)(false);
	(0, react.useEffect)(() => {
		let active = true;
		const check = () => {
			fetchAuthStatus().then((res) => {
				if (active) setStatus(res);
			}).catch(() => {});
		};
		check();
		const onAuthChanged = () => check();
		window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
		const timer = window.setInterval(check, 15e3);
		return () => {
			active = false;
			window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
			window.clearInterval(timer);
		};
	}, []);
	if (isDesktopClientOrigin()) return null;
	if (!status || status.desktopUnsupported || !status.enabled || status.needsBootstrap || status.authenticated) return null;
	const handleLogin = async (e) => {
		e.preventDefault();
		setSubmitting(true);
		setError(null);
		try {
			await loginWithPassword(username.trim(), password);
			if (isDesktopTransport()) {
				setUsername("");
				setPassword("");
				setSubmitting(false);
			} else window.location.reload();
		} catch (err) {
			setError(err instanceof Error ? err.message : "登录失败，请检查账号密码");
			setSubmitting(false);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.overlayBackdrop,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
			className: styles_module_css_default.overlayCard,
			onSubmit: (e) => void handleLogin(e),
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
					className: styles_module_css_default.title,
					children: "DeepSeek Harness 多租户登录"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: styles_module_css_default.subtitle,
					children: "当前实例已启用多租户权限管控，请使用管理员分配的账号密码登录。"
				})] }),
				error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.bannerError,
					children: error
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.field,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "用户名" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						className: styles_module_css_default.input,
						value: username,
						onChange: (e) => setUsername(e.target.value),
						required: true,
						autoFocus: true,
						placeholder: "请输入用户名"
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.field,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "密码" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						className: styles_module_css_default.input,
						type: "password",
						value: password,
						onChange: (e) => setPassword(e.target.value),
						required: true,
						placeholder: "请输入密码"
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "submit",
					className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
					disabled: submitting,
					children: submitting ? "登录中…" : "登录"
				})
			]
		})
	});
}

//#endregion
//#region src/client/SetupCard.tsx
function SetupCard() {
	const [status, setStatus] = (0, react.useState)(null);
	(0, react.useEffect)(() => {
		const refresh = () => {
			fetchAuthStatus().then(setStatus).catch(() => {});
		};
		refresh();
		window.addEventListener(AUTH_CHANGED_EVENT, refresh);
		return () => {
			window.removeEventListener(AUTH_CHANGED_EVENT, refresh);
		};
	}, []);
	if (!status) return null;
	if (status.desktopUnsupported) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DesktopUnsupportedNotice, { compact: true });
	if (status.needsBootstrap) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.settingsAccountInline,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: { minWidth: 0 },
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
				style: { fontSize: 13 },
				children: "多租户权限管控（待初始化）"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "尚未创建管理员账号，请前往「设置 → 账号与多租户」完成初始化。"
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
			className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeMuted}`,
			children: "待初始化"
		})]
	});
	if (status.authenticated && status.user) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountSettingsCard, {
		variant: "inline",
		user: status.user,
		description: status.user.role === "admin" ? `${status.user.username} · 多租户管控${status.enabled ? "已启用" : "已暂停"}` : `${status.user.username} · 托管子账号`
	});
	return null;
}

//#endregion
//#region src/store/types.ts
const DEFAULT_LOGIN_PAGE_CONFIG = {
	brandName: "DeepSeek Harness",
	title: "工作台",
	subtitle: "登录账户以继续访问业务工作台",
	heroKicker: "ENTERPRISE AI WORKSPACE",
	heroTitle: "让每一次智能协作\n更清晰、更高效",
	heroDesc: "统一模型接入、知识库权限与团队工作区，让业务决策建立在安全、可控的数据之上。",
	backgroundImageUrl: "",
	submitLabel: "登录",
	footerHint: "如需开通账号、重置密码或调整权限，请联系系统管理员。",
	logoUrl: "",
	theme: "minimal-light",
	customCss: ""
};
const PLUGIN_BRIDGE_SYMBOL = Symbol.for("dsh.plugin.bridge.v1");

//#endregion
//#region src/client/AuditLogsTab.tsx
const ACTION_LABELS = {
	bootstrap: "初始化管理员",
	login_success: "登录成功",
	login_failed: "登录失败",
	logout: "退出登录",
	change_password: "自助改密",
	user_created: "新增成员",
	user_updated: "更新成员",
	user_deleted: "删除成员",
	user_revoked: "强制下线",
	config_changed: "全局开关",
	login_page_updated: "登录页配置"
};
function formatTime(ts) {
	const d = new Date(ts);
	const pad = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function AuditLogsTab({ logs }) {
	const [query, setQuery] = (0, react.useState)("");
	const [actionFilter, setActionFilter] = (0, react.useState)("all");
	const [resultFilter, setResultFilter] = (0, react.useState)("all");
	const filtered = (0, react.useMemo)(() => {
		const q = query.trim().toLowerCase();
		return logs.filter((item) => {
			if (actionFilter !== "all" && item.action !== actionFilter) return false;
			if (resultFilter === "ok" && !item.ok) return false;
			if (resultFilter === "fail" && item.ok) return false;
			if (!q) return true;
			return item.actorUsername.toLowerCase().includes(q) || (item.targetUsername ?? "").toLowerCase().includes(q) || (item.detail ?? "").toLowerCase().includes(q) || (item.ip ?? "").toLowerCase().includes(q) || (ACTION_LABELS[item.action] ?? item.action).toLowerCase().includes(q);
		});
	}, [
		logs,
		query,
		actionFilter,
		resultFilter
	]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.card,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.wbToolbar,
			style: { marginBottom: 14 },
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.btnRow,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", {
						style: { fontSize: 13.5 },
						children: [
							"安全审计日志（",
							filtered.length,
							"）"
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
						className: styles_module_css_default.select,
						style: {
							height: 30,
							fontSize: 12
						},
						value: actionFilter,
						onChange: (e) => setActionFilter(e.target.value),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
							value: "all",
							children: "全部事件"
						}), Object.entries(ACTION_LABELS).map(([k, label]) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
							value: k,
							children: label
						}, k))]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
						className: styles_module_css_default.select,
						style: {
							height: 30,
							fontSize: 12
						},
						value: resultFilter,
						onChange: (e) => setResultFilter(e.target.value),
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: "all",
								children: "全部结果"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: "ok",
								children: "成功"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: "fail",
								children: "失败 / 拦截"
							})
						]
					})
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				className: styles_module_css_default.wbSearch,
				placeholder: "搜索操作人、目标账号、详情或 IP…",
				value: query,
				onChange: (e) => setQuery(e.target.value)
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.tableWrap,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
				className: styles_module_css_default.table,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "时间" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "事件类型" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "操作人" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "目标对象" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "详情" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "来源" }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "结果" })
				] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tbody", { children: [filtered.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
						className: styles_module_css_default.mono,
						style: { whiteSpace: "nowrap" },
						children: formatTime(item.timestamp)
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: `${styles_module_css_default.badge} ${item.ok ? styles_module_css_default.badgeMuted : styles_module_css_default.badgeDanger}`,
						children: ACTION_LABELS[item.action] ?? item.action
					}) }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
						style: { fontWeight: 500 },
						children: item.actorUsername
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
						className: styles_module_css_default.mono,
						children: item.targetUsername || "-"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
						style: { maxWidth: 320 },
						children: item.detail || "-"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
						className: styles_module_css_default.mono,
						children: item.ip || "-"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: `${styles_module_css_default.badge} ${item.ok ? styles_module_css_default.badgeSuccess : styles_module_css_default.badgeDanger}`,
						children: item.ok ? "成功" : "失败"
					}) })
				] }, item.id)), filtered.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
					colSpan: 7,
					style: {
						textAlign: "center",
						padding: 28,
						opacity: .6
					},
					children: "暂无匹配的审计日志记录"
				}) })] })]
			})
		})]
	});
}

//#endregion
//#region src/client/FeedbackTab.tsx
const CATEGORY_LABELS = {
	bug: "使用问题",
	feature: "功能建议",
	permission: "权限申请",
	other: "其他反馈"
};
const STATUS_META = {
	open: {
		label: "待处理",
		className: "fbStatusOpen"
	},
	replied: {
		label: "已回复",
		className: "fbStatusReplied"
	},
	closed: {
		label: "已关闭",
		className: "fbStatusClosed"
	}
};
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
function formatDateTime(ts) {
	if (!ts) return "-";
	const d = new Date(ts);
	const pad = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function readFileAsDataUrl(file) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === "string") resolve(reader.result);
			else reject(/* @__PURE__ */ new Error("读取图片失败"));
		};
		reader.onerror = () => reject(/* @__PURE__ */ new Error("读取图片失败"));
		reader.readAsDataURL(file);
	});
}
function StatusBadge({ status }) {
	const meta = STATUS_META[status] ?? STATUS_META.open;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		className: `${styles_module_css_default.fbStatusBadge} ${styles_module_css_default[meta.className]}`,
		children: meta.label
	});
}
function ImageLightbox({ src, onClose }) {
	(0, react.useEffect)(() => {
		if (!src) return;
		const onKey = (e) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [src, onClose]);
	if (!src) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.fbLightbox,
		role: "dialog",
		"aria-modal": "true",
		onClick: onClose,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
			src,
			alt: "反馈附图预览",
			className: styles_module_css_default.fbLightboxImg,
			onClick: (e) => e.stopPropagation()
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
			type: "button",
			className: styles_module_css_default.fbLightboxClose,
			onClick: onClose,
			"aria-label": "关闭大图预览",
			children: "×"
		})]
	});
}
function SubUserFeedbackTab() {
	const [items, setItems] = (0, react.useState)([]);
	const [loading, setLoading] = (0, react.useState)(true);
	const [selectedId, setSelectedId] = (0, react.useState)(null);
	const [category, setCategory] = (0, react.useState)("bug");
	const [title, setTitle] = (0, react.useState)("");
	const [content, setContent] = (0, react.useState)("");
	const [draftImages, setDraftImages] = (0, react.useState)([]);
	const [submitting, setSubmitting] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)(null);
	const [notice, setNotice] = (0, react.useState)(null);
	const [lightboxSrc, setLightboxSrc] = (0, react.useState)(null);
	const fileInputRef = (0, react.useRef)(null);
	const loadList = (0, react.useCallback)(async () => {
		setLoading(true);
		try {
			const res = await fetchFeedbackList();
			setItems(res.items);
			setSelectedId((prev) => {
				if (prev && res.items.some((i) => i.id === prev)) return prev;
				return res.items[0]?.id ?? null;
			});
		} catch (err) {
			setError(err instanceof Error ? err.message : "加载反馈列表失败");
		} finally {
			setLoading(false);
		}
	}, []);
	(0, react.useEffect)(() => {
		loadList();
	}, [loadList]);
	const appendImageFiles = async (files) => {
		setError(null);
		const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
		if (list.length === 0) return;
		const remain = MAX_IMAGES - draftImages.length;
		if (remain <= 0) {
			setError(`最多上传 ${MAX_IMAGES} 张图片`);
			return;
		}
		const next = [];
		for (const file of list.slice(0, remain)) {
			if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
				setError("仅支持 PNG、JPEG、WebP 或 GIF 图片");
				continue;
			}
			if (file.size > MAX_IMAGE_BYTES) {
				setError(`图片「${file.name}」超过 5MB 限制`);
				continue;
			}
			try {
				const dataUrl = await readFileAsDataUrl(file);
				next.push({
					id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
					name: file.name || "截图",
					dataUrl
				});
			} catch {
				setError("读取图片失败，请重试");
			}
		}
		if (next.length > 0) setDraftImages((prev) => [...prev, ...next].slice(0, MAX_IMAGES));
	};
	const handlePaste = (e) => {
		const pastedFiles = e.clipboardData?.files;
		if (pastedFiles && pastedFiles.length > 0) {
			const imgs = Array.from(pastedFiles).filter((f) => f.type.startsWith("image/"));
			if (imgs.length > 0) {
				e.preventDefault();
				appendImageFiles(imgs);
			}
		}
	};
	const handleSubmit = async (e) => {
		e.preventDefault();
		setError(null);
		setNotice(null);
		if (!title.trim() || !content.trim()) {
			setError("请填写反馈标题与详细描述");
			return;
		}
		setSubmitting(true);
		try {
			const created = await submitFeedback({
				category,
				title: title.trim(),
				content: content.trim(),
				images: draftImages.map((img) => ({ dataUrl: img.dataUrl }))
			});
			setItems((prev) => [created, ...prev]);
			setSelectedId(created.id);
			setTitle("");
			setContent("");
			setDraftImages([]);
			setNotice("反馈已提交给管理员，可在下方列表查看处理状态与回复。");
		} catch (err) {
			setError(err instanceof Error ? err.message : "提交反馈失败");
		} finally {
			setSubmitting(false);
		}
	};
	const selected = (0, react.useMemo)(() => items.find((i) => i.id === selectedId) ?? null, [items, selectedId]);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			gap: 16
		},
		children: [
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: error
			}),
			notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerOk,
				children: notice
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: styles_module_css_default.card,
				onSubmit: (e) => void handleSubmit(e),
				onPaste: handlePaste,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.headerRow,
						style: { marginBottom: 12 },
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
							style: { fontSize: 14 },
							children: "提交使用反馈"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: styles_module_css_default.subtitle,
							style: { margin: "2px 0 0" },
							children: "遇到问题、需要新功能或权限调整，可图文提交给系统管理员（支持 Ctrl+V 直接粘贴截图）。"
						})] })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.gridTwo,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "反馈分类" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
								className: styles_module_css_default.select,
								value: category,
								onChange: (e) => setCategory(e.target.value),
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "bug",
										children: "使用问题"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "feature",
										children: "功能建议"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "permission",
										children: "权限申请"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: "other",
										children: "其他反馈"
									})
								]
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "反馈标题 *" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: title,
								onChange: (e) => setTitle(e.target.value),
								placeholder: "简要概括遇到的问题或建议",
								maxLength: 100,
								required: true
							})]
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.field,
						style: { marginTop: 12 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "详细说明 *" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							className: styles_module_css_default.textarea,
							rows: 4,
							value: content,
							onChange: (e) => setContent(e.target.value),
							placeholder: "请描述具体场景、报错信息或期望效果，可在此处直接 Ctrl+V 粘贴截图…",
							maxLength: 4e3,
							required: true
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.field,
						style: { marginTop: 12 },
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.headerRow,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [
									"附图截图（可选，最多 ",
									MAX_IMAGES,
									" 张，单张 ≤ 5MB）"
								] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									type: "button",
									className: styles_module_css_default.btn,
									disabled: draftImages.length >= MAX_IMAGES,
									onClick: () => fileInputRef.current?.click(),
									children: [
										"选择图片 (",
										draftImages.length,
										"/",
										MAX_IMAGES,
										")"
									]
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								ref: fileInputRef,
								type: "file",
								accept: "image/png,image/jpeg,image/webp,image/gif",
								multiple: true,
								style: { display: "none" },
								onChange: (e) => {
									if (e.target.files) appendImageFiles(e.target.files);
									e.target.value = "";
								}
							}),
							draftImages.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.fbThumbGrid,
								children: draftImages.map((img) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.fbThumbItem,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
										src: img.dataUrl,
										alt: img.name,
										className: styles_module_css_default.fbThumbImg,
										onClick: () => setLightboxSrc(img.dataUrl)
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.fbThumbRemove,
										onClick: () => setDraftImages((prev) => prev.filter((x) => x.id !== img.id)),
										"aria-label": "移除图片",
										children: "×"
									})]
								}, img.id))
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.btnRow,
						style: {
							marginTop: 14,
							justifyContent: "flex-end"
						},
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "submit",
							className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
							disabled: submitting,
							children: submitting ? "提交中…" : "提交反馈"
						})
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.fbSplit,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.card,
					style: {
						padding: 0,
						overflow: "hidden"
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.fbListHeader,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", { children: [
							"我的反馈记录 (",
							items.length,
							")"
						] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: styles_module_css_default.btn,
							onClick: () => void loadList(),
							disabled: loading,
							children: "刷新"
						})]
					}), loading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.fbEmpty,
						children: "加载中…"
					}) : items.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.fbEmpty,
						children: "暂无提交记录"
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.fbList,
						children: items.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: `${styles_module_css_default.fbListItem} ${selectedId === item.id ? styles_module_css_default.fbListItemActive : ""}`,
							onClick: () => setSelectedId(item.id),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.fbListRowTop,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.fbListTitle,
									children: item.title
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusBadge, { status: item.status })]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.fbListRowMeta,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: CATEGORY_LABELS[item.category] ?? item.category }),
									item.images.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
										"· ",
										item.images.length,
										" 张附图"
									] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["· ", formatDateTime(item.createdAt)] })
								]
							})]
						}, item.id))
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.card,
					children: !selected ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.fbEmpty,
						children: "选择左侧任意反馈以查看详情与管理员回复"
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.fbDetail,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.headerRow,
								style: { alignItems: "flex-start" },
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
									style: {
										margin: 0,
										fontSize: 15
									},
									children: selected.title
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
									className: styles_module_css_default.subtitle,
									style: { margin: "4px 0 0" },
									children: [
										CATEGORY_LABELS[selected.category] ?? selected.category,
										" · 提交于 ",
										formatDateTime(selected.createdAt)
									]
								})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusBadge, { status: selected.status })]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.fbContentBox,
								children: selected.content
							}),
							selected.images.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.subtitle,
								style: { marginBottom: 6 },
								children: "附图（点击查看大图）"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.fbThumbGrid,
								children: selected.images.map((img) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.fbThumbItem,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
										src: img.url,
										alt: img.filename,
										className: styles_module_css_default.fbThumbImg,
										onClick: () => setLightboxSrc(img.url)
									})
								}, img.id))
							})] }),
							selected.adminReply ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.fbReplyBox,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.fbReplyHeader,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "管理员回复" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: styles_module_css_default.subtitle,
										children: [
											selected.adminReplyBy ?? "管理员",
											" · ",
											formatDateTime(selected.adminReplyAt)
										]
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.fbReplyText,
									children: selected.adminReply
								})]
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.subtitle,
								children: selected.status === "closed" ? "该反馈已关闭。" : "等待管理员查看与回复…"
							})
						]
					})
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ImageLightbox, {
				src: lightboxSrc,
				onClose: () => setLightboxSrc(null)
			})
		]
	});
}
function AdminFeedbackTab({ onOpenCountChange, onError, onNotice }) {
	const [items, setItems] = (0, react.useState)([]);
	const [loading, setLoading] = (0, react.useState)(true);
	const [statusFilter, setStatusFilter] = (0, react.useState)("all");
	const [categoryFilter, setCategoryFilter] = (0, react.useState)("all");
	const [keyword, setKeyword] = (0, react.useState)("");
	const [selectedId, setSelectedId] = (0, react.useState)(null);
	const [replyText, setReplyText] = (0, react.useState)("");
	const [busy, setBusy] = (0, react.useState)(false);
	const [lightboxSrc, setLightboxSrc] = (0, react.useState)(null);
	const syncOpenCount = (0, react.useCallback)((list) => {
		onOpenCountChange?.(list.filter((i) => i.status === "open").length);
	}, [onOpenCountChange]);
	const loadList = (0, react.useCallback)(async () => {
		setLoading(true);
		try {
			const res = await fetchFeedbackList();
			setItems(res.items);
			syncOpenCount(res.items);
			setSelectedId((prev) => {
				if (prev && res.items.some((i) => i.id === prev)) return prev;
				return res.items[0]?.id ?? null;
			});
		} catch (err) {
			onError(err instanceof Error ? err.message : "加载用户反馈列表失败");
		} finally {
			setLoading(false);
		}
	}, [onError, syncOpenCount]);
	(0, react.useEffect)(() => {
		loadList();
	}, [loadList]);
	const filtered = (0, react.useMemo)(() => {
		const kw = keyword.trim().toLowerCase();
		return items.filter((item) => {
			if (statusFilter !== "all" && item.status !== statusFilter) return false;
			if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
			if (kw) {
				if (!`${item.title} ${item.content} ${item.username} ${item.displayName}`.toLowerCase().includes(kw)) return false;
			}
			return true;
		});
	}, [
		items,
		statusFilter,
		categoryFilter,
		keyword
	]);
	const selected = (0, react.useMemo)(() => items.find((i) => i.id === selectedId) ?? filtered[0] ?? null, [
		items,
		filtered,
		selectedId
	]);
	(0, react.useEffect)(() => {
		setReplyText(selected?.adminReply ?? "");
	}, [selected?.id, selected?.adminReply]);
	const replaceItem = (updated) => {
		setItems((prev) => {
			const next = prev.map((x) => x.id === updated.id ? updated : x);
			syncOpenCount(next);
			return next;
		});
	};
	const handleReply = async (e) => {
		e.preventDefault();
		if (!selected) return;
		if (!replyText.trim()) {
			onError("请输入回复内容");
			return;
		}
		setBusy(true);
		try {
			replaceItem(await replyFeedback(selected.id, replyText.trim()));
			onNotice("已回复用户反馈");
		} catch (err) {
			onError(err instanceof Error ? err.message : "回复失败");
		} finally {
			setBusy(false);
		}
	};
	const handleStatusChange = async (nextStatus) => {
		if (!selected) return;
		setBusy(true);
		try {
			replaceItem(await updateFeedbackStatus(selected.id, nextStatus));
			onNotice(nextStatus === "closed" ? "反馈已关闭" : "反馈已重新打开");
		} catch (err) {
			onError(err instanceof Error ? err.message : "更新状态失败");
		} finally {
			setBusy(false);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: {
			display: "flex",
			flexDirection: "column",
			gap: 14
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.headerRow,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.btnRow,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", {
							style: { fontSize: 14 },
							children: [
								"用户反馈 (",
								filtered.length,
								")"
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
							className: styles_module_css_default.select,
							style: { width: "auto" },
							value: statusFilter,
							onChange: (e) => setStatusFilter(e.target.value),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "all",
									children: "全部状态"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "open",
									children: "待处理"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "replied",
									children: "已回复"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "closed",
									children: "已关闭"
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
							className: styles_module_css_default.select,
							style: { width: "auto" },
							value: categoryFilter,
							onChange: (e) => setCategoryFilter(e.target.value),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "all",
									children: "全部分类"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "bug",
									children: "使用问题"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "feature",
									children: "功能建议"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "permission",
									children: "权限申请"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "other",
									children: "其他反馈"
								})
							]
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.btnRow,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						className: styles_module_css_default.input,
						style: { width: 220 },
						value: keyword,
						onChange: (e) => setKeyword(e.target.value),
						placeholder: "搜索标题、正文或提交人…"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: styles_module_css_default.btn,
						onClick: () => void loadList(),
						disabled: loading,
						children: "刷新"
					})]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.fbSplit,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.card,
					style: {
						padding: 0,
						overflow: "hidden"
					},
					children: loading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.fbEmpty,
						children: "加载中…"
					}) : filtered.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.fbEmpty,
						children: "暂无符合条件的反馈"
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.fbList,
						children: filtered.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: `${styles_module_css_default.fbListItem} ${selected?.id === item.id ? styles_module_css_default.fbListItemActive : ""}`,
							onClick: () => setSelectedId(item.id),
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.fbListRowTop,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.fbListTitle,
									children: item.title
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusBadge, { status: item.status })]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.fbListRowMeta,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
										item.displayName,
										" (@",
										item.username,
										")"
									] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["· ", CATEGORY_LABELS[item.category] ?? item.category] }),
									item.images.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
										"· ",
										item.images.length,
										" 图"
									] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["· ", formatDateTime(item.createdAt)] })
								]
							})]
						}, item.id))
					})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.wbDetailCard,
					children: !selected ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.fbEmpty,
						children: "请选择左侧任意反馈查看详情"
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.fbDetail,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.headerRow,
								style: { alignItems: "flex-start" },
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: { minWidth: 0 },
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.btnRow,
											style: {
												gap: 8,
												marginBottom: 4
											},
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(StatusBadge, { status: selected.status }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: styles_module_css_default.badgeMuted,
												style: {
													fontSize: 11,
													padding: "2px 7px",
													borderRadius: 999
												},
												children: CATEGORY_LABELS[selected.category] ?? selected.category
											})]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
											className: styles_module_css_default.title,
											style: { margin: "4px 0 2px" },
											children: selected.title
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
											className: styles_module_css_default.subtitle,
											style: { margin: 0 },
											children: [
												"提交人：",
												selected.displayName,
												" (@",
												selected.username,
												") · ",
												formatDateTime(selected.createdAt)
											]
										})
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.btnRow,
									style: { flexShrink: 0 },
									children: selected.status !== "closed" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										disabled: busy,
										onClick: () => void handleStatusChange("closed"),
										children: "关闭反馈"
									}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										disabled: busy,
										onClick: () => void handleStatusChange(selected.adminReply ? "replied" : "open"),
										children: "重新打开"
									})
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.fbContentBox,
								children: selected.content
							}),
							selected.images.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.subtitle,
								style: { marginBottom: 6 },
								children: [
									"用户附图（",
									selected.images.length,
									" 张，点击放大）"
								]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.fbThumbGrid,
								children: selected.images.map((img) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.fbThumbItem,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
										src: img.url,
										alt: img.filename,
										className: styles_module_css_default.fbThumbImg,
										onClick: () => setLightboxSrc(img.url)
									})
								}, img.id))
							})] }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
								className: styles_module_css_default.wbSection,
								onSubmit: (e) => void handleReply(e),
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.headerRow,
										style: { marginBottom: 8 },
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
											className: styles_module_css_default.wbSectionTitle,
											style: { margin: 0 },
											children: "管理员回复"
										}), selected.adminReplyAt && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: styles_module_css_default.subtitle,
											children: [
												"上次回复：",
												selected.adminReplyBy,
												" · ",
												formatDateTime(selected.adminReplyAt)
											]
										})]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										className: styles_module_css_default.textarea,
										rows: 4,
										value: replyText,
										onChange: (e) => setReplyText(e.target.value),
										placeholder: "输入给用户的回复内容（提交后状态自动变为「已回复」）…",
										maxLength: 4e3
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: styles_module_css_default.btnRow,
										style: {
											marginTop: 10,
											justifyContent: "flex-end"
										},
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "submit",
											className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
											disabled: busy || !replyText.trim(),
											children: busy ? "提交中…" : selected.adminReply ? "更新回复" : "发送回复"
										})
									})
								]
							})
						]
					})
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ImageLightbox, {
				src: lightboxSrc,
				onClose: () => setLightboxSrc(null)
			})
		]
	});
}

//#endregion
//#region src/auth/login-page.ts
function sanitizeCustomCss(raw) {
	return raw.replace(/<\/style/gi, "<\\/style");
}
function sanitizeImageUrl(raw) {
	const trimmed = raw.trim();
	if (!trimmed) return "";
	if (/^(https?:\/\/|\/|data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);)/i.test(trimmed)) return trimmed;
	return "";
}
function formatMultilineHtml(text) {
	return escapeHtml(text).replace(/\r?\n/g, "<br />");
}
/**
* 自包含独立登录页与首次初始化管理员向导 HTML（零外部 CDN 依赖，适用于公司内网离线环境）。
*
* 固定登录核心字段与 DOM 钩子（自定义 CSS 可安全覆盖样式，不会破坏登录流程）：
* - 页面容器: `body.dsh-login-page` (`data-theme`, `data-mode`)
* - 左右分栏容器: `.dsh-login-shell`
* - 左侧视觉面板: `.dsh-login-hero` / `.dsh-login-brand` / `.dsh-login-logo` / `.dsh-login-brand-name` / `.dsh-login-kicker` / `.dsh-login-hero-title` / `.dsh-login-hero-desc` / `.dsh-login-hero-meta`
* - 右侧登录面板: `main.dsh-login-card` / `.dsh-login-title` / `.dsh-login-subtitle`
* - 错误提示: `#errorBox.dsh-login-error`
* - 固定表单: `form#authForm.dsh-login-form`
*   - 用户名字段: `.dsh-login-field[data-field="username"]` -> `input#username[name="username"]`
*   - 密码字段: `.dsh-login-field[data-field="password"]` -> `input#password[name="password"]`
*   - 提交按钮: `button#submitBtn.dsh-login-submit[type="submit"]`
* - 页脚提示: `.dsh-login-footer`
*/
function renderLoginPageHtml(options) {
	const needsBootstrap = options.needsBootstrap;
	const preview = Boolean(options.preview);
	const cfg = {
		brandName: options.loginPage?.brandName?.trim() || DEFAULT_LOGIN_PAGE_CONFIG.brandName,
		title: options.loginPage?.title?.trim() || DEFAULT_LOGIN_PAGE_CONFIG.title,
		subtitle: options.loginPage?.subtitle !== void 0 ? options.loginPage.subtitle.trim() : DEFAULT_LOGIN_PAGE_CONFIG.subtitle,
		heroKicker: options.loginPage?.heroKicker !== void 0 ? options.loginPage.heroKicker.trim() : DEFAULT_LOGIN_PAGE_CONFIG.heroKicker,
		heroTitle: options.loginPage?.heroTitle !== void 0 ? options.loginPage.heroTitle.trim() : DEFAULT_LOGIN_PAGE_CONFIG.heroTitle,
		heroDesc: options.loginPage?.heroDesc !== void 0 ? options.loginPage.heroDesc.trim() : DEFAULT_LOGIN_PAGE_CONFIG.heroDesc,
		backgroundImageUrl: sanitizeImageUrl(options.loginPage?.backgroundImageUrl ?? ""),
		submitLabel: options.loginPage?.submitLabel?.trim() || DEFAULT_LOGIN_PAGE_CONFIG.submitLabel,
		footerHint: options.loginPage?.footerHint !== void 0 ? options.loginPage.footerHint.trim() : DEFAULT_LOGIN_PAGE_CONFIG.footerHint,
		logoUrl: sanitizeImageUrl(options.loginPage?.logoUrl ?? ""),
		theme: options.loginPage?.theme === "obsidian" || options.loginPage?.theme === "minimal-light" || options.loginPage?.theme === "auto" ? options.loginPage.theme : DEFAULT_LOGIN_PAGE_CONFIG.theme,
		customCss: sanitizeCustomCss(options.loginPage?.customCss ?? "")
	};
	const formTitle = cfg.title;
	const formSubtitle = needsBootstrap ? "首次部署 · 创建系统管理员账号以启用工作台" : cfg.subtitle;
	const greetingText = needsBootstrap ? "首次初始化向导" : "欢迎回来";
	const pageTitle = options.title ?? (needsBootstrap ? `初始化管理员 - ${cfg.brandName}` : `登录 - ${cfg.brandName}`);
	const submitText = needsBootstrap ? "创建管理员并登录" : cfg.submitLabel;
	const footerText = needsBootstrap ? "密码将使用 scrypt 加盐哈希保存，不会明文存储。初始化完成后可在控制台新增子用户。" : cfg.footerHint;
	const logoHtml = cfg.logoUrl ? `<img src="${escapeHtml(cfg.logoUrl)}" alt="" class="dsh-login-logo-img" />` : `<span class="dsh-login-logo-fallback" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2.5L4.5 5.5v5.8c0 5 3.2 9.6 7.5 10.7 4.3-1.1 7.5-5.7 7.5-10.7V5.5L12 2.5z"/>
          <circle cx="12" cy="11.2" r="2.3"/>
        </svg>
      </span>`;
	const heroBgHtml = cfg.backgroundImageUrl ? `<img src="${escapeHtml(cfg.backgroundImageUrl)}" alt="" class="dsh-login-hero-bg-img" aria-hidden="true" />` : "";
	return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pageTitle)}</title>
  <style id="dsh-default-css">
    :root {
      --dsh-login-hero-bg: #0b1829;
      --dsh-login-card-bg: #ffffff;
      --dsh-login-card-border: #e5eaf1;
      --dsh-login-text: #111827;
      --dsh-login-muted: #6b7280;
      --dsh-login-subtle: #9ca3af;
      --dsh-login-input-bg: #fafbfd;
      --dsh-login-input-bg-focus: #ffffff;
      --dsh-login-input-border: #e2e8f0;
      --dsh-login-input-focus: #1565c0;
      --dsh-login-accent: #1565c0;
      --dsh-login-accent-hover: #0f52a3;
      --dsh-login-accent-soft: #eef5fc;
      --dsh-login-accent-text: #ffffff;
      --dsh-login-danger: #dc2626;
      --dsh-login-danger-bg: #fef2f2;
      --dsh-login-danger-border: rgba(220, 38, 38, 0.24);
      --dsh-login-radius: 6px;
      color-scheme: light;
    }

    body[data-theme="obsidian"] {
      --dsh-login-card-bg: #0f141e;
      --dsh-login-card-border: rgba(255, 255, 255, 0.08);
      --dsh-login-text: #f3f5f8;
      --dsh-login-muted: #94a3b8;
      --dsh-login-subtle: #64748b;
      --dsh-login-input-bg: rgba(255, 255, 255, 0.04);
      --dsh-login-input-bg-focus: rgba(255, 255, 255, 0.065);
      --dsh-login-input-border: rgba(255, 255, 255, 0.12);
      --dsh-login-input-focus: #3b82f6;
      --dsh-login-accent: #2563eb;
      --dsh-login-accent-hover: #1d4ed8;
      --dsh-login-accent-soft: rgba(37, 99, 235, 0.16);
      --dsh-login-danger: #f87171;
      --dsh-login-danger-bg: rgba(239, 68, 68, 0.13);
      --dsh-login-danger-border: rgba(239, 68, 68, 0.3);
      color-scheme: dark;
    }

    @media (prefers-color-scheme: dark) {
      body[data-theme="auto"] {
        --dsh-login-card-bg: #0f141e;
        --dsh-login-card-border: rgba(255, 255, 255, 0.08);
        --dsh-login-text: #f3f5f8;
        --dsh-login-muted: #94a3b8;
        --dsh-login-subtle: #64748b;
        --dsh-login-input-bg: rgba(255, 255, 255, 0.04);
        --dsh-login-input-bg-focus: rgba(255, 255, 255, 0.065);
        --dsh-login-input-border: rgba(255, 255, 255, 0.12);
        --dsh-login-input-focus: #3b82f6;
        --dsh-login-accent: #2563eb;
        --dsh-login-accent-hover: #1d4ed8;
        --dsh-login-accent-soft: rgba(37, 99, 235, 0.16);
        --dsh-login-danger: #f87171;
        --dsh-login-danger-bg: rgba(239, 68, 68, 0.13);
        --dsh-login-danger-border: rgba(239, 68, 68, 0.3);
        color-scheme: dark;
      }
    }

    *, *::before, *::after { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      min-height: 100dvh;
    }

    body.dsh-login-page {
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      -webkit-font-smoothing: antialiased;
      color: var(--dsh-login-text);
      background: var(--dsh-login-card-bg);
    }

    .dsh-sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .dsh-login-shell {
      min-height: 100dvh;
      width: 100%;
      display: grid;
      grid-template-columns: minmax(0, 1.85fr) minmax(380px, 1fr);
    }

    /* ===== 左侧深蓝品牌视觉区 ===== */
    .dsh-login-hero {
      position: relative;
      overflow: hidden;
      background-color: var(--dsh-login-hero-bg);
      background-image:
        radial-gradient(68% 60% at 72% 24%, rgba(71, 128, 198, 0.34), transparent 72%),
        radial-gradient(52% 48% at 18% 82%, rgba(20, 82, 156, 0.38), transparent 70%),
        linear-gradient(125deg, #071324 0%, #0e223d 48%, #1d3550 100%);
      color: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: clamp(28px, 4vw, 52px) clamp(32px, 5.2vw, 76px);
      isolation: isolate;
    }

    /* 内置极简建筑光影线条（无自定义背景图时呈现层次感） */
    .dsh-login-hero::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      background:
        linear-gradient(90deg, rgba(6, 17, 34, 0.72) 0%, rgba(10, 25, 47, 0.38) 56%, rgba(12, 28, 52, 0.24) 100%),
        repeating-linear-gradient(
          90deg,
          transparent 0,
          transparent 148px,
          rgba(255, 255, 255, 0.025) 148px,
          rgba(255, 255, 255, 0.025) 149px
        );
    }

    .dsh-login-hero::after {
      content: "";
      position: absolute;
      inset: 0;
      z-index: 2;
      pointer-events: none;
      background: linear-gradient(180deg, rgba(6, 16, 32, 0.32) 0%, transparent 28%, transparent 70%, rgba(5, 13, 26, 0.52) 100%);
    }

    .dsh-login-hero-bg-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      z-index: 0;
      filter: saturate(0.85) brightness(0.76);
      transform: scale(1.01);
    }

    .dsh-login-brand,
    .dsh-login-hero-body,
    .dsh-login-hero-meta {
      position: relative;
      z-index: 3;
    }

    .dsh-login-brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .dsh-login-logo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .dsh-login-logo-img {
      height: 30px;
      width: auto;
      max-width: 156px;
      object-fit: contain;
      display: block;
    }

    .dsh-login-logo-fallback {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.18);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .dsh-login-brand-name {
      font-size: 17px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #ffffff;
      line-height: 1.2;
    }

    .dsh-login-hero-body {
      max-width: 580px;
      margin: auto 0;
      padding: 40px 0 28px;
    }

    .dsh-login-kicker {
      margin: 0 0 18px;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #60a5fa;
    }

    .dsh-login-hero-title {
      margin: 0 0 22px;
      font-size: clamp(2rem, 1.35rem + 2.1vw, 3.15rem);
      font-weight: 700;
      line-height: 1.25;
      letter-spacing: -0.015em;
      color: #ffffff;
    }

    .dsh-login-hero-desc {
      margin: 0;
      font-size: 14px;
      line-height: 1.78;
      color: rgba(226, 232, 240, 0.78);
      max-width: 500px;
    }

    .dsh-login-hero-meta {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px;
      max-width: 540px;
      padding-top: 22px;
      border-top: 1px solid rgba(255, 255, 255, 0.14);
    }

    .dsh-login-meta-item {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .dsh-login-meta-label {
      font-size: 11.5px;
      color: rgba(203, 213, 225, 0.62);
      letter-spacing: 0.02em;
    }

    .dsh-login-meta-value {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 13.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.94);
    }

    .dsh-status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #34d399;
      box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.22);
      flex-shrink: 0;
    }

    /* ===== 右侧登录表单区 ===== */
    .dsh-login-card {
      position: relative;
      background: var(--dsh-login-card-bg);
      border-left: 1px solid var(--dsh-login-card-border);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      padding: 28px clamp(28px, 4vw, 56px) 22px;
      min-height: 100dvh;
    }

    .dsh-login-top-bar {
      width: 100%;
      display: flex;
      justify-content: flex-end;
      min-height: 24px;
    }

    .dsh-login-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--dsh-login-accent-soft);
      color: var(--dsh-login-accent);
      font-weight: 500;
    }

    .dsh-login-panel-inner {
      width: 100%;
      max-width: 340px;
      margin: auto 0;
      padding: 16px 0 24px;
    }

    .dsh-login-accent-bar {
      width: 24px;
      height: 2.5px;
      border-radius: 2px;
      background: var(--dsh-login-accent);
      margin-bottom: 14px;
    }

    .dsh-login-greeting {
      margin: 0;
      font-size: 13px;
      color: var(--dsh-login-muted);
      font-weight: 400;
    }

    .dsh-login-title {
      margin: 5px 0 8px;
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.015em;
      line-height: 1.25;
      color: var(--dsh-login-text);
    }

    .dsh-login-subtitle {
      margin: 0 0 28px;
      font-size: 13px;
      color: var(--dsh-login-muted);
      line-height: 1.55;
    }

    .dsh-login-error {
      display: none;
      margin-bottom: 16px;
      padding: 10px 12px;
      border-radius: var(--dsh-login-radius);
      background: var(--dsh-login-danger-bg);
      border: 1px solid var(--dsh-login-danger-border);
      color: var(--dsh-login-danger);
      font-size: 13px;
      line-height: 1.45;
    }
    .dsh-login-error.visible { display: block; }

    .dsh-login-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .dsh-login-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .dsh-login-label {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--dsh-login-text);
    }

    .dsh-login-input-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }

    .dsh-login-input-icon {
      position: absolute;
      left: 13px;
      color: var(--dsh-login-subtle);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }

    .dsh-login-input {
      width: 100%;
      height: 44px;
      padding: 0 13px;
      border: 1px solid var(--dsh-login-input-border);
      border-radius: var(--dsh-login-radius);
      background: var(--dsh-login-input-bg);
      color: var(--dsh-login-text);
      font-size: 14px;
      outline: none;
      transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
    }

    .dsh-login-input-with-icon {
      padding-left: 38px;
    }

    .dsh-login-input-pwd {
      padding-right: 40px;
    }

    .dsh-login-input::placeholder {
      color: var(--dsh-login-subtle);
    }

    .dsh-login-input:focus {
      border-color: var(--dsh-login-input-focus);
      background: var(--dsh-login-input-bg-focus);
      box-shadow: 0 0 0 3px rgba(21, 101, 192, 0.12);
    }

    .dsh-login-eye {
      position: absolute;
      right: 6px;
      width: 30px;
      height: 30px;
      border: none;
      border-radius: 5px;
      background: transparent;
      color: var(--dsh-login-subtle);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: color 0.15s ease, background-color 0.15s ease;
    }

    .dsh-login-eye:hover {
      color: var(--dsh-login-text);
      background: rgba(128, 128, 128, 0.1);
    }

    .dsh-login-options {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: -2px;
    }

    .dsh-login-remember {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 12.5px;
      color: var(--dsh-login-muted);
      cursor: pointer;
      user-select: none;
    }

    .dsh-login-remember input {
      width: 14px;
      height: 14px;
      margin: 0;
      accent-color: var(--dsh-login-accent);
      cursor: pointer;
    }

    .dsh-login-submit {
      width: 100%;
      height: 44px;
      margin-top: 6px;
      border: none;
      border-radius: var(--dsh-login-radius);
      background: var(--dsh-login-accent);
      color: var(--dsh-login-accent-text);
      font-size: 14.5px;
      font-weight: 600;
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: background-color 0.16s ease, transform 0.1s ease, opacity 0.16s ease;
    }

    .dsh-login-submit:hover:not(:disabled) {
      background: var(--dsh-login-accent-hover);
    }

    .dsh-login-submit:active:not(:disabled) {
      transform: scale(0.992);
    }

    .dsh-login-submit:disabled {
      opacity: 0.62;
      cursor: not-allowed;
    }

    .dsh-login-footer {
      margin: 0;
      padding: 12px 8px 0;
      font-size: 11.5px;
      color: var(--dsh-login-subtle);
      text-align: center;
      line-height: 1.6;
    }

    @media (max-width: 860px) {
      .dsh-login-shell {
        grid-template-columns: 1fr;
        grid-template-rows: auto 1fr;
      }

      .dsh-login-hero {
        padding: 22px 24px 24px;
        gap: 14px;
      }

      .dsh-login-hero-body {
        padding: 4px 0 0;
      }

      .dsh-login-kicker {
        margin-bottom: 8px;
        font-size: 11px;
      }

      .dsh-login-hero-title {
        font-size: clamp(1.35rem, 1.05rem + 2vw, 1.85rem);
        margin-bottom: 0;
      }

      .dsh-login-hero-desc,
      .dsh-login-hero-meta {
        display: none;
      }

      .dsh-login-card {
        min-height: auto;
        border-left: none;
        padding: 28px 24px 24px;
      }

      .dsh-login-top-bar {
        display: none;
      }
    }
  </style>
  ${cfg.customCss ? `<style id="dsh-custom-css">\n${cfg.customCss}\n  </style>` : ""}
</head>
<body class="dsh-login-page" data-theme="${escapeHtml(cfg.theme)}" data-mode="${needsBootstrap ? "bootstrap" : "login"}">
  <div class="dsh-login-shell">
    <section class="dsh-login-hero" aria-label="品牌介绍">
      ${heroBgHtml}
      <header class="dsh-login-brand">
        <div class="dsh-login-logo">${logoHtml}</div>
        <span class="dsh-login-brand-name">${escapeHtml(cfg.brandName)}</span>
      </header>

      <div class="dsh-login-hero-body">
        ${cfg.heroKicker ? `<p class="dsh-login-kicker">${escapeHtml(cfg.heroKicker)}</p>` : ""}
        ${cfg.heroTitle ? `<h2 class="dsh-login-hero-title">${formatMultilineHtml(cfg.heroTitle)}</h2>` : ""}
        ${cfg.heroDesc ? `<p class="dsh-login-hero-desc">${escapeHtml(cfg.heroDesc)}</p>` : ""}
      </div>

      <div class="dsh-login-hero-meta">
        <div class="dsh-login-meta-item">
          <span class="dsh-login-meta-label">多租户隔离</span>
          <span class="dsh-login-meta-value">独立工作区</span>
        </div>
        <div class="dsh-login-meta-item">
          <span class="dsh-login-meta-label">权限管控</span>
          <span class="dsh-login-meta-value">精细授权</span>
        </div>
        <div class="dsh-login-meta-item">
          <span class="dsh-login-meta-label">服务状态</span>
          <span class="dsh-login-meta-value"><span class="dsh-status-dot" aria-hidden="true"></span>运行正常</span>
        </div>
      </div>
    </section>

    <main class="dsh-login-card">
      <div class="dsh-login-top-bar">
        ${needsBootstrap ? "<span class=\"dsh-login-badge\">首次初始化</span>" : ""}
      </div>

      <div class="dsh-login-panel-inner">
        <div class="dsh-login-accent-bar" aria-hidden="true"></div>
        <p class="dsh-login-greeting">${escapeHtml(greetingText)}</p>
        <h1 class="dsh-login-title">${escapeHtml(formTitle)}</h1>
        ${formSubtitle ? `<p class="dsh-login-subtitle">${escapeHtml(formSubtitle)}</p>` : ""}

        <div id="errorBox" class="dsh-login-error" role="alert"></div>

        <form id="authForm" class="dsh-login-form" autocomplete="on">
          <div class="dsh-login-field" data-field="username">
            <label class="dsh-login-label${needsBootstrap ? "" : " dsh-sr-only"}" for="username">${needsBootstrap ? "管理员用户名" : "账号"}</label>
            <div class="dsh-login-input-wrap">
              <span class="dsh-login-input-icon" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 21a8 8 0 0 0-16 0"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
              </span>
              <input
                id="username"
                name="username"
                class="dsh-login-input dsh-login-input-with-icon"
                type="text"
                required
                minlength="2"
                maxlength="48"
                autocomplete="username"
                spellcheck="false"
                autocorrect="off"
                autocapitalize="none"
                enterkeyhint="next"
                placeholder="${needsBootstrap ? "例如 admin" : "账号"}"
              />
            </div>
          </div>
          ${needsBootstrap ? `<div class="dsh-login-field" data-field="displayName">
            <label class="dsh-login-label" for="displayName">显示名称（可选）</label>
            <input id="displayName" name="displayName" class="dsh-login-input" type="text" maxlength="64" autocomplete="name" enterkeyhint="next" placeholder="系统管理员" />
          </div>` : ""}
          <div class="dsh-login-field" data-field="password">
            <label class="dsh-login-label${needsBootstrap ? "" : " dsh-sr-only"}" for="password">密码</label>
            <div class="dsh-login-input-wrap">
              <span class="dsh-login-input-icon" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="4" y="11" width="16" height="10" rx="2"/>
                  <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
                </svg>
              </span>
              <input
                id="password"
                name="password"
                class="dsh-login-input dsh-login-input-with-icon dsh-login-input-pwd"
                type="password"
                required
                minlength="6"
                autocomplete="${needsBootstrap ? "new-password" : "current-password"}"
                enterkeyhint="${needsBootstrap ? "next" : "done"}"
                placeholder="${needsBootstrap ? "至少 6 位字符" : "密码"}"
              />
              <button type="button" id="togglePwdBtn" class="dsh-login-eye" aria-label="显示或隐藏密码" aria-pressed="false" title="显示/隐藏密码">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              </button>
            </div>
          </div>
          ${needsBootstrap ? `<div class="dsh-login-field" data-field="confirmPassword">
            <label class="dsh-login-label" for="confirmPassword">确认密码</label>
            <input id="confirmPassword" name="confirmPassword" class="dsh-login-input" type="password" required minlength="6" autocomplete="new-password" enterkeyhint="done" placeholder="再次输入密码" />
          </div>` : `<div class="dsh-login-options">
            <label class="dsh-login-remember">
              <input type="checkbox" id="rememberUser" />
              <span>记住账号</span>
            </label>
          </div>`}
          <button id="submitBtn" class="dsh-login-submit" type="submit">${escapeHtml(submitText)}</button>
        </form>
      </div>

      ${footerText ? `<p class="dsh-login-footer">${escapeHtml(footerText)}</p>` : "<div></div>"}
    </main>
  </div>

  <script>
    (function () {
      var isBootstrap = ${needsBootstrap ? "true" : "false"};
      var isPreview = ${preview ? "true" : "false"};
      var REMEMBER_KEY = 'dsh-multi-tenancy:remember-username';
      var form = document.getElementById('authForm');
      var errorBox = document.getElementById('errorBox');
      var submitBtn = document.getElementById('submitBtn');
      var userInput = document.getElementById('username');
      var pwdInput = document.getElementById('password');
      var togglePwdBtn = document.getElementById('togglePwdBtn');
      var rememberChk = document.getElementById('rememberUser');
      var defaultSubmitText = submitBtn ? submitBtn.textContent : '登录';

      if (!isBootstrap && !isPreview && userInput && rememberChk) {
        try {
          var savedUser = window.localStorage.getItem(REMEMBER_KEY);
          if (savedUser) {
            userInput.value = savedUser;
            rememberChk.checked = true;
          }
        } catch (e) {}
      }

      if (togglePwdBtn && pwdInput) {
        togglePwdBtn.addEventListener('click', function () {
          var showing = pwdInput.type === 'text';
          pwdInput.type = showing ? 'password' : 'text';
          togglePwdBtn.setAttribute('aria-pressed', showing ? 'false' : 'true');
        });
      }

      function showError(msg) {
        errorBox.textContent = msg;
        errorBox.classList.add('visible');
      }

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        errorBox.classList.remove('visible');
        if (isPreview) {
          showError('当前为登录页预览模式，提交已拦截。');
          return;
        }

        var username = userInput.value.trim();
        var password = pwdInput.value;

        if (isBootstrap) {
          var confirmPassword = document.getElementById('confirmPassword').value;
          if (password !== confirmPassword) {
            showError('两次输入的密码不一致');
            return;
          }
        }

        submitBtn.disabled = true;
        submitBtn.textContent = isBootstrap ? '正在初始化…' : '正在登录…';
        try {
          var endpoint = isBootstrap
            ? '/plugins/dsh-multi-tenancy/auth/bootstrap'
            : '/plugins/dsh-multi-tenancy/auth/login';
          var payload = { username: username, password: password };
          if (isBootstrap) {
            payload.displayName = document.getElementById('displayName').value.trim();
          }
          var res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload)
          });
          var data = await res.json().catch(function () { return {}; });
          if (!res.ok || !data.ok) {
            showError(data.error || '操作失败，请检查账号密码');
            submitBtn.disabled = false;
            submitBtn.textContent = defaultSubmitText;
            return;
          }
          if (!isBootstrap && rememberChk) {
            try {
              if (rememberChk.checked && username) {
                window.localStorage.setItem(REMEMBER_KEY, username);
              } else {
                window.localStorage.removeItem(REMEMBER_KEY);
              }
            } catch (e) {}
          }
          window.location.replace('/');
        } catch (err) {
          showError('网络请求失败，请稍后重试');
          submitBtn.disabled = false;
          submitBtn.textContent = defaultSubmitText;
        }
      });
    })();
  <\/script>
</body>
</html>`;
}
function escapeHtml(text) {
	return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");
}

//#endregion
//#region src/client/LoginPageSettingsTab.tsx
const CSS_PRESETS = [
	{
		label: "商务深蓝",
		theme: "minimal-light",
		css: `/* 商务深蓝预设：左深蓝光影 + 右纯白表单 */
:root {
  --dsh-login-accent: #1565c0;
  --dsh-login-accent-hover: #0f52a3;
  --dsh-login-radius: 6px;
}
.dsh-login-hero {
  background-image:
    radial-gradient(68% 60% at 72% 24%, rgba(71, 128, 198, 0.36), transparent 72%),
    linear-gradient(125deg, #071324 0%, #0e223d 50%, #1d3550 100%);
}`
	},
	{
		label: "深空暗夜",
		theme: "obsidian",
		css: `/* 深空暗夜预设：全深色质感 */
body[data-theme="obsidian"] {
  --dsh-login-card-bg: #0b0f17;
  --dsh-login-accent: #4d6bfe;
  --dsh-login-accent-hover: #3b59ec;
  --dsh-login-input-focus: #4d6bfe;
}
.dsh-login-submit {
  background: linear-gradient(135deg, #4d6bfe, #6366f1);
}`
	},
	{
		label: "终端暗绿",
		theme: "obsidian",
		css: `/* 终端暗绿预设 */
body[data-theme="obsidian"] {
  --dsh-login-card-bg: #080d0b;
  --dsh-login-accent: #10b981;
  --dsh-login-accent-hover: #059669;
  --dsh-login-input-focus: #10b981;
}
.dsh-login-hero {
  background-image:
    radial-gradient(60% 55% at 75% 25%, rgba(16, 185, 129, 0.25), transparent 70%),
    linear-gradient(130deg, #040d0a 0%, #0a1f18 55%, #0f2f24 100%);
}
.dsh-login-kicker {
  color: #34d399;
}`
	}
];
const FIXED_FIELDS_REF = [
	{
		selector: "form#authForm.dsh-login-form",
		desc: "固定登录表单（不可移除）"
	},
	{
		selector: "input#username[name=\"username\"]",
		desc: "必填 · 用户名输入框"
	},
	{
		selector: "input#password[name=\"password\"]",
		desc: "必填 · 密码输入框"
	},
	{
		selector: "button#submitBtn.dsh-login-submit",
		desc: "必填 · 登录提交按钮"
	},
	{
		selector: "#errorBox.dsh-login-error",
		desc: "错误提示条（触发时带 .visible）"
	},
	{
		selector: ".dsh-login-shell / .dsh-login-hero",
		desc: "左右分栏容器 / 左侧品牌视觉面板"
	},
	{
		selector: ".dsh-login-brand / .dsh-login-logo / .dsh-login-brand-name",
		desc: "左上角品牌栏 / Logo / 品牌名"
	},
	{
		selector: ".dsh-login-kicker / .dsh-login-hero-title / .dsh-login-hero-desc",
		desc: "左侧眉标 / 主标语 / 描述"
	},
	{
		selector: "main.dsh-login-card / .dsh-login-title / .dsh-login-subtitle",
		desc: "右侧登录面板 / 标题 / 副标题"
	},
	{
		selector: ".dsh-login-footer",
		desc: "底部版权或提示文案"
	}
];
const DESKTOP_PREVIEW_WIDTH = 1160;
const DESKTOP_PREVIEW_HEIGHT = 680;
function LoginPageSettingsTab({ initialConfig, onSaved, onError, onNotice }) {
	const [draft, setDraft] = (0, react.useState)(() => ({
		...DEFAULT_LOGIN_PAGE_CONFIG,
		...initialConfig
	}));
	const [saving, setSaving] = (0, react.useState)(false);
	const [showRef, setShowRef] = (0, react.useState)(false);
	const [previewMode, setPreviewMode] = (0, react.useState)("login");
	const [previewViewport, setPreviewViewport] = (0, react.useState)("desktop");
	const previewContainerRef = (0, react.useRef)(null);
	const [previewScale, setPreviewScale] = (0, react.useState)(.5);
	(0, react.useEffect)(() => {
		setDraft({
			...DEFAULT_LOGIN_PAGE_CONFIG,
			...initialConfig
		});
	}, [initialConfig]);
	(0, react.useEffect)(() => {
		const el = previewContainerRef.current;
		if (!el || typeof ResizeObserver === "undefined") return;
		const update = () => {
			const width = el.clientWidth;
			if (width > 0) setPreviewScale(Math.min(1, width / DESKTOP_PREVIEW_WIDTH));
		};
		update();
		const observer = new ResizeObserver(update);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	const previewHtml = (0, react.useMemo)(() => renderLoginPageHtml({
		needsBootstrap: previewMode === "bootstrap",
		loginPage: draft,
		preview: true
	}), [draft, previewMode]);
	const cssBytes = (0, react.useMemo)(() => new TextEncoder().encode(draft.customCss).length, [draft.customCss]);
	const handleCssKeyDown = (e) => {
		if (e.key !== "Tab") return;
		e.preventDefault();
		const target = e.currentTarget;
		const start = target.selectionStart;
		const end = target.selectionEnd;
		const next = `${draft.customCss.slice(0, start)}  ${draft.customCss.slice(end)}`;
		setDraft({
			...draft,
			customCss: next
		});
		window.requestAnimationFrame(() => {
			target.selectionStart = start + 2;
			target.selectionEnd = start + 2;
		});
	};
	const handleSave = async () => {
		setSaving(true);
		try {
			onSaved(await saveLoginPageConfig(draft));
			onNotice("登录页配置已保存并立即生效");
		} catch (err) {
			onError(err instanceof Error ? err.message : "保存登录页配置失败");
		} finally {
			setSaving(false);
		}
	};
	const handleReset = async () => {
		if (!window.confirm("确认恢复默认登录页配置并清空自定义 CSS？")) return;
		setSaving(true);
		try {
			const saved = await saveLoginPageConfig({ ...DEFAULT_LOGIN_PAGE_CONFIG });
			setDraft(saved);
			onSaved(saved);
			onNotice("已恢复默认登录页样式");
		} catch (err) {
			onError(err instanceof Error ? err.message : "重置登录页配置失败");
		} finally {
			setSaving(false);
		}
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.loginConfigSplit,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.wbDetailCard,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.headerRow,
					style: {
						flexWrap: "nowrap",
						alignItems: "flex-start"
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: { minWidth: 0 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
							className: styles_module_css_default.title,
							children: "登录页外观与品牌定制"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: styles_module_css_default.subtitle,
							children: "自定义品牌名称、Logo 地址、左侧视觉文案、背景图与 CSS 样式。"
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.btnRow,
						style: {
							flexWrap: "nowrap",
							flexShrink: 0
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: styles_module_css_default.btn,
							onClick: () => void handleReset(),
							disabled: saving,
							children: "恢复默认"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
							onClick: () => void handleSave(),
							disabled: saving,
							children: saving ? "保存中…" : "保存配置"
						})]
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.wbSection,
					style: {
						marginTop: 0,
						paddingTop: 0,
						borderTop: "none"
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
							className: styles_module_css_default.wbSectionTitle,
							children: "品牌标识与左侧视觉区"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.gridTwo,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "左上角品牌名称" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									value: draft.brandName,
									onChange: (e) => setDraft({
										...draft,
										brandName: e.target.value
									}),
									placeholder: "例如 LEOCH CRM",
									maxLength: 80
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "左侧英文眉标" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									value: draft.heroKicker,
									onChange: (e) => setDraft({
										...draft,
										heroKicker: e.target.value
									}),
									placeholder: DEFAULT_LOGIN_PAGE_CONFIG.heroKicker,
									maxLength: 80
								})]
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "品牌图标 Logo 地址（支持 https://、站内路径 / 或 data:image/...）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: draft.logoUrl,
								onChange: (e) => setDraft({
									...draft,
									logoUrl: e.target.value
								}),
								placeholder: "输入图片地址，留空则使用内置矢量徽标"
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "左侧主宣传标语（支持回车换行）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
								className: styles_module_css_default.textarea,
								rows: 2,
								style: { minHeight: 62 },
								value: draft.heroTitle,
								onChange: (e) => setDraft({
									...draft,
									heroTitle: e.target.value
								}),
								placeholder: DEFAULT_LOGIN_PAGE_CONFIG.heroTitle,
								maxLength: 120
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "左侧描述文案" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: draft.heroDesc,
								onChange: (e) => setDraft({
									...draft,
									heroDesc: e.target.value
								}),
								placeholder: DEFAULT_LOGIN_PAGE_CONFIG.heroDesc,
								maxLength: 240
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "左侧背景图地址（可选，留空使用内置深蓝光影背景）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: draft.backgroundImageUrl,
								onChange: (e) => setDraft({
									...draft,
									backgroundImageUrl: e.target.value
								}),
								placeholder: "支持 https://、站内路径 / 或 data:image/..."
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.wbSection,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
							className: styles_module_css_default.wbSectionTitle,
							children: "右侧登录表单区"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.gridTwo,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "表单主标题" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										value: draft.title,
										onChange: (e) => setDraft({
											...draft,
											title: e.target.value
										}),
										placeholder: "例如 CRM / 工作台",
										maxLength: 80
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "表单副标题" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										value: draft.subtitle,
										onChange: (e) => setDraft({
											...draft,
											subtitle: e.target.value
										}),
										placeholder: DEFAULT_LOGIN_PAGE_CONFIG.subtitle,
										maxLength: 160
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "登录按钮文案" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										value: draft.submitLabel,
										onChange: (e) => setDraft({
											...draft,
											submitLabel: e.target.value
										}),
										placeholder: DEFAULT_LOGIN_PAGE_CONFIG.submitLabel,
										maxLength: 40
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "右侧面板主题" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
										className: styles_module_css_default.select,
										value: draft.theme,
										onChange: (e) => setDraft({
											...draft,
											theme: e.target.value
										}),
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: "minimal-light",
												children: "商务浅色（默认）"
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: "obsidian",
												children: "深邃暗黑"
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: "auto",
												children: "跟随系统明暗"
											})
										]
									})]
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "底部版权 / 提示文案" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: draft.footerHint,
								onChange: (e) => setDraft({
									...draft,
									footerHint: e.target.value
								}),
								placeholder: DEFAULT_LOGIN_PAGE_CONFIG.footerHint,
								maxLength: 240
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.wbSection,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.headerRow,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
								className: styles_module_css_default.wbSectionTitle,
								children: "自定义 CSS"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: styles_module_css_default.subtitle,
								children: "注入在默认样式表之后，支持覆盖 CSS 变量或任意 .dsh-login-* 选择器"
							})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.btnRow,
								children: [CSS_PRESETS.map((preset) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: styles_module_css_default.btn,
									onClick: () => setDraft({
										...draft,
										...preset.theme ? { theme: preset.theme } : {},
										customCss: preset.css
									}),
									children: preset.label
								}, preset.label)), draft.customCss && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: styles_module_css_default.btn,
									onClick: () => setDraft({
										...draft,
										customCss: ""
									}),
									children: "清空 CSS"
								})]
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							className: `${styles_module_css_default.textarea} ${styles_module_css_default.codeArea}`,
							value: draft.customCss,
							onChange: (e) => setDraft({
								...draft,
								customCss: e.target.value
							}),
							onKeyDown: handleCssKeyDown,
							placeholder: `/* 示例：通过 CSS 变量或类名自定义登录页（支持 Tab 缩进） */\n:root {\n  --dsh-login-accent: #1565c0;\n  --dsh-login-radius: 6px;\n}`,
							spellCheck: false
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.headerRow,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: styles_module_css_default.subtitle,
								children: "支持 Tab 键插入 2 空格缩进；保存时自动过滤非法闭合标签"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: styles_module_css_default.mono,
								children: [(cssBytes / 1024).toFixed(1), " / 64.0 KB"]
							})]
						})
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.wbSection,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.headerRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: styles_module_css_default.wbSectionTitle,
							children: "固定登录字段与 CSS 选择器速查"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: `${styles_module_css_default.btn} ${styles_module_css_default.btnGhost}`,
							onClick: () => setShowRef((v) => !v),
							children: showRef ? "收起" : "展开速查表"
						})]
					}), showRef && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
						className: styles_module_css_default.selectorTable,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "选择器 / 固定字段" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "说明" })] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: FIXED_FIELDS_REF.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
							className: styles_module_css_default.mono,
							children: row.selector
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.desc })] }, row.selector)) })]
					})]
				})
			]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.previewShell,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.previewTopBar,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.previewDots,
						"aria-hidden": "true",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: styles_module_css_default.previewDot }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: styles_module_css_default.previewDot }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: styles_module_css_default.previewDot })
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.btnRow,
						style: { gap: 6 },
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: `${styles_module_css_default.filterPill} ${previewMode === "login" ? styles_module_css_default.filterPillActive : ""}`,
								style: {
									height: 22,
									fontSize: 11
								},
								onClick: () => setPreviewMode("login"),
								children: "登录态"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: `${styles_module_css_default.filterPill} ${previewMode === "bootstrap" ? styles_module_css_default.filterPillActive : ""}`,
								style: {
									height: 22,
									fontSize: 11
								},
								onClick: () => setPreviewMode("bootstrap"),
								children: "初始化态"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: `${styles_module_css_default.filterPill} ${previewViewport === "desktop" ? styles_module_css_default.filterPillActive : ""}`,
								style: {
									height: 22,
									fontSize: 11
								},
								onClick: () => setPreviewViewport("desktop"),
								children: "桌面分栏"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: `${styles_module_css_default.filterPill} ${previewViewport === "compact" ? styles_module_css_default.filterPillActive : ""}`,
								style: {
									height: 22,
									fontSize: 11
								},
								onClick: () => setPreviewViewport("compact"),
								children: "窄屏"
							})
						]
					}),
					!isDesktopTransport() ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
						href: "/login?preview=1",
						target: "_blank",
						rel: "noreferrer",
						className: styles_module_css_default.btn,
						style: {
							textDecoration: "none",
							height: 24,
							fontSize: 11
						},
						children: "新标签页打开"
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: styles_module_css_default.subtitle,
						children: "Desktop 预览"
					})
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				ref: previewContainerRef,
				className: styles_module_css_default.previewStage,
				style: previewViewport === "desktop" ? { height: Math.round(DESKTOP_PREVIEW_HEIGHT * previewScale) } : { height: 600 },
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("iframe", {
					title: "登录页实时预览",
					className: previewViewport === "desktop" ? styles_module_css_default.previewFrameDesktop : styles_module_css_default.previewFrame,
					style: previewViewport === "desktop" ? {
						width: DESKTOP_PREVIEW_WIDTH,
						height: DESKTOP_PREVIEW_HEIGHT,
						transform: `scale(${previewScale})`
					} : void 0,
					sandbox: "allow-scripts",
					srcDoc: previewHtml
				})
			})]
		})]
	});
}

//#endregion
//#region src/client/UsageTrendChart.tsx
function formatCompact(n) {
	if (!Number.isFinite(n) || n <= 0) return "0";
	if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
	if (n >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
	return String(n);
}
function UsageTrendChart({ title, series }) {
	const [range, setRange] = (0, react.useState)(14);
	const [metric, setMetric] = (0, react.useState)("totalTokens");
	const sliced = (0, react.useMemo)(() => series.slice(-range), [series, range]);
	const maxVal = (0, react.useMemo)(() => Math.max(1, ...sliced.map((p) => p[metric])), [sliced, metric]);
	const totalSum = (0, react.useMemo)(() => sliced.reduce((acc, p) => acc + p[metric], 0), [sliced, metric]);
	if (sliced.length === 0) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.trendCard,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.headerRow,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					alignItems: "baseline",
					gap: 10
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
					style: { fontSize: 12.5 },
					children: title
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					className: styles_module_css_default.subtitle,
					children: [
						"近 ",
						range,
						" 天合计：",
						formatCompact(totalSum),
						" ",
						metric === "totalTokens" ? "tokens" : "次"
					]
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.filterPills,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.filterPill} ${metric === "totalTokens" ? styles_module_css_default.filterPillActive : ""}`,
						style: {
							height: 22,
							fontSize: 11
						},
						onClick: () => setMetric("totalTokens"),
						children: "Tokens"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.filterPill} ${metric === "requests" ? styles_module_css_default.filterPillActive : ""}`,
						style: {
							height: 22,
							fontSize: 11
						},
						onClick: () => setMetric("requests"),
						children: "请求数"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.filterPill} ${range === 7 ? styles_module_css_default.filterPillActive : ""}`,
						style: {
							height: 22,
							fontSize: 11
						},
						onClick: () => setRange(7),
						children: "7天"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.filterPill} ${range === 14 ? styles_module_css_default.filterPillActive : ""}`,
						style: {
							height: 22,
							fontSize: 11
						},
						onClick: () => setRange(14),
						children: "14天"
					})
				]
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.trendBars,
			style: { gridTemplateColumns: `repeat(${sliced.length}, minmax(0, 1fr))` },
			children: sliced.map((item) => {
				const val = item[metric];
				const pct = val > 0 ? Math.max(8, Math.round(val / maxVal * 100)) : 4;
				const shortDate = item.date.slice(5);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.trendBarCol,
					title: `${item.date}\n请求：${item.requests} 次\nTokens：${item.totalTokens.toLocaleString()}`,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.trendBarTrack,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: `${styles_module_css_default.trendBar} ${val === 0 ? styles_module_css_default.trendBarZero : ""}`,
							style: { height: `${pct}%` }
						})
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: styles_module_css_default.trendBarLabel,
						children: shortDate
					})]
				}, item.date);
			})
		})]
	});
}

//#endregion
//#region src/client/TenantWorkbench.tsx
const PERMISSION_TEMPLATES = [
	{
		id: "readonly-qa",
		label: "仅问答（安全只读）",
		role: "user",
		allowShell: false,
		denyHighRisk: true,
		dailyRequests: 200,
		dailyTokens: 5e5,
		monthlyTokens: 5e6
	},
	{
		id: "dev-member",
		label: "研发成员（含 Shell）",
		role: "user",
		allowShell: true,
		denyHighRisk: false,
		dailyRequests: 0,
		dailyTokens: 0,
		monthlyTokens: 0
	},
	{
		id: "temp-trial",
		label: "临时试用（7 天）",
		role: "user",
		allowShell: false,
		denyHighRisk: true,
		dailyRequests: 50,
		dailyTokens: 2e5,
		monthlyTokens: 1e6,
		expireDays: 7
	},
	{
		id: "sys-admin",
		label: "系统管理员",
		role: "admin",
		allowShell: true,
		denyHighRisk: false,
		dailyRequests: 0,
		dailyTokens: 0,
		monthlyTokens: 0
	}
];
function formatNumber(n) {
	if (!Number.isFinite(n) || n <= 0) return "0";
	if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
	if (n >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
	return String(n);
}
function usageRatio(used, limit) {
	if (!limit || limit <= 0) return 0;
	return Math.min(100, Math.round(used / limit * 100));
}
function progressClass(pct) {
	const base = styles_module_css_default.wbProgressFill ?? "";
	if (pct >= 90) return `${base} ${styles_module_css_default.wbProgressDanger ?? ""}`.trim();
	if (pct >= 70) return `${base} ${styles_module_css_default.wbProgressWarn ?? ""}`.trim();
	return base;
}
function parseListInput(raw) {
	return raw.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
}
/** 保留路径尾部关键目录（如 .../tenants/alice），避免公共前缀占满列宽 */
function formatTailPath(raw) {
	if (!raw) return "默认隔离目录";
	const normalized = raw.replaceAll("\\", "/");
	const parts = normalized.split("/").filter(Boolean);
	if (parts.length <= 2) return normalized;
	return `…/${parts.slice(-2).join("/")}`;
}
function toDateInputValue(ts) {
	if (!ts || !Number.isFinite(ts) || ts <= 0) return "";
	const d = new Date(ts);
	const pad = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fromDateInputValue(val) {
	const trimmed = val.trim();
	if (!trimmed) return null;
	const [y, m, d] = trimmed.split("-").map(Number);
	if (!y || !m || !d) return null;
	return new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
}
function daysFromNowDateInput(days) {
	return toDateInputValue(Date.now() + days * 24 * 60 * 60 * 1e3);
}
function getExpiryMeta(expiresAt) {
	if (!expiresAt || !Number.isFinite(expiresAt) || expiresAt <= 0) return {
		label: "永久",
		kind: "none"
	};
	const diffMs = expiresAt - Date.now();
	if (diffMs <= 0) return {
		label: "已过期",
		kind: "expired"
	};
	const days = Math.ceil(diffMs / (1440 * 60 * 1e3));
	if (days <= 7) return {
		label: `剩 ${days} 天`,
		kind: "warn"
	};
	return {
		label: `${toDateInputValue(expiresAt)} 止`,
		kind: "ok"
	};
}
function TenantWorkbench() {
	const [activeTab, setActiveTab] = (0, react.useState)("users");
	const [subUserTab, setSubUserTab] = (0, react.useState)("quota");
	const [openFeedbackCount, setOpenFeedbackCount] = (0, react.useState)(0);
	const [authStatus, setAuthStatus] = (0, react.useState)(null);
	const [overview, setOverview] = (0, react.useState)(null);
	const [loading, setLoading] = (0, react.useState)(true);
	const [submitting, setSubmitting] = (0, react.useState)(false);
	const [error, setError] = (0, react.useState)(null);
	const [notice, setNotice] = (0, react.useState)(null);
	const [initUsername, setInitUsername] = (0, react.useState)("admin");
	const [initDisplayName, setInitDisplayName] = (0, react.useState)("系统管理员");
	const [initPassword, setInitPassword] = (0, react.useState)("");
	const [initConfirm, setInitConfirm] = (0, react.useState)("");
	const [searchQuery, setSearchQuery] = (0, react.useState)("");
	const [roleFilter, setRoleFilter] = (0, react.useState)("all");
	const [statusFilter, setStatusFilter] = (0, react.useState)("all");
	const [rowMenu, setRowMenu] = (0, react.useState)(null);
	const [toolSearch, setToolSearch] = (0, react.useState)("");
	const [modelSearch, setModelSearch] = (0, react.useState)("");
	const [modelProviderFilter, setModelProviderFilter] = (0, react.useState)("all");
	const [showCreateModal, setShowCreateModal] = (0, react.useState)(false);
	const [newUsername, setNewUsername] = (0, react.useState)("");
	const [newDisplayName, setNewDisplayName] = (0, react.useState)("");
	const [newPassword, setNewPassword] = (0, react.useState)("");
	const [newRole, setNewRole] = (0, react.useState)("user");
	const [newAllowShell, setNewAllowShell] = (0, react.useState)(false);
	const [newDeniedTools, setNewDeniedTools] = (0, react.useState)([]);
	const [newDailyReq, setNewDailyReq] = (0, react.useState)("0");
	const [newDailyTok, setNewDailyTok] = (0, react.useState)("0");
	const [newMonthlyTok, setNewMonthlyTok] = (0, react.useState)("0");
	const [newExpiresDate, setNewExpiresDate] = (0, react.useState)("");
	const [resetPwdUser, setResetPwdUser] = (0, react.useState)(null);
	const [resetPwdValue, setResetPwdValue] = (0, react.useState)("");
	const [selectedUserId, setSelectedUserId] = (0, react.useState)(null);
	const [pickerSearch, setPickerSearch] = (0, react.useState)("");
	const [draftRole, setDraftRole] = (0, react.useState)("user");
	const [draftAllowShell, setDraftAllowShell] = (0, react.useState)(false);
	const [draftExpiresDate, setDraftExpiresDate] = (0, react.useState)("");
	const [draftDeniedTools, setDraftDeniedTools] = (0, react.useState)([]);
	const [draftAllowedToolsText, setDraftAllowedToolsText] = (0, react.useState)("");
	const [draftModels, setDraftModels] = (0, react.useState)([]);
	const [draftDailyReq, setDraftDailyReq] = (0, react.useState)("0");
	const [draftDailyTok, setDraftDailyTok] = (0, react.useState)("0");
	const [draftMonthlyTok, setDraftMonthlyTok] = (0, react.useState)("0");
	const [draftPlugins, setDraftPlugins] = (0, react.useState)([]);
	const [draftCustomPluginsText, setDraftCustomPluginsText] = (0, react.useState)("");
	const [draftKnowledgeBases, setDraftKnowledgeBases] = (0, react.useState)([]);
	const [draftWeknoraAllowWrite, setDraftWeknoraAllowWrite] = (0, react.useState)(false);
	const [kbSearch, setKbSearch] = (0, react.useState)("");
	const syncDraftFromUser = (0, react.useCallback)((u, installedPluginIds$1) => {
		if (!u) return;
		setDraftRole(u.role);
		setDraftAllowShell(u.allowShell);
		setDraftExpiresDate(toDateInputValue(u.expiresAt));
		setDraftDeniedTools([...u.deniedTools]);
		setDraftAllowedToolsText(u.allowedTools.join("\n"));
		setDraftModels([...u.allowedModels]);
		setDraftDailyReq(String(u.quota.dailyRequests));
		setDraftDailyTok(String(u.quota.dailyTokens));
		setDraftMonthlyTok(String(u.quota.monthlyTokens));
		const known = u.allowedPlugins.filter((p) => installedPluginIds$1.has(p));
		const custom = u.allowedPlugins.filter((p) => !installedPluginIds$1.has(p));
		setDraftPlugins(known);
		setDraftCustomPluginsText(custom.join("\n"));
		setDraftKnowledgeBases([...u.allowedKnowledgeBases ?? []]);
		setDraftWeknoraAllowWrite(typeof u.weknoraAllowWrite === "boolean" ? u.weknoraAllowWrite : u.role === "admin");
	}, []);
	const load = (0, react.useCallback)(async () => {
		setLoading(true);
		setError(null);
		try {
			const status = await fetchAuthStatus();
			setAuthStatus(status);
			if (status.authenticated && status.user?.role === "admin") {
				const data = await fetchAdminOverview();
				setOverview(data);
				fetchFeedbackList().then((res) => setOpenFeedbackCount(res.openCount)).catch(() => {});
				const installedSet = new Set(data.plugins.map((p) => p.id));
				setSelectedUserId((prev) => {
					const nextId = prev && data.users.some((u) => u.id === prev) ? prev : data.users.find((u) => u.role === "user")?.id ?? data.users[0]?.id ?? null;
					syncDraftFromUser(data.users.find((u) => u.id === nextId), installedSet);
					return nextId;
				});
			} else setOverview(null);
		} catch (err) {
			setError(err instanceof Error ? err.message : "加载多租户数据失败");
		} finally {
			setLoading(false);
		}
	}, [syncDraftFromUser]);
	(0, react.useEffect)(() => {
		load();
		const onAuthChanged = () => {
			load();
		};
		window.addEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
		return () => {
			window.removeEventListener(AUTH_CHANGED_EVENT, onAuthChanged);
		};
	}, [load]);
	(0, react.useEffect)(() => {
		if (!rowMenu) return;
		const close = () => setRowMenu(null);
		window.addEventListener("click", close);
		window.addEventListener("resize", close);
		window.addEventListener("scroll", close, true);
		return () => {
			window.removeEventListener("click", close);
			window.removeEventListener("resize", close);
			window.removeEventListener("scroll", close, true);
		};
	}, [rowMenu]);
	const installedPluginIds = (0, react.useMemo)(() => new Set((overview?.plugins ?? []).map((p) => p.id)), [overview?.plugins]);
	const highRiskToolNames = (0, react.useMemo)(() => (overview?.tools ?? []).filter((t) => t.highRisk).map((t) => t.name), [overview?.tools]);
	const selectedUser = (0, react.useMemo)(() => overview?.users.find((u) => u.id === selectedUserId) ?? null, [overview?.users, selectedUserId]);
	const selectUser = (u) => {
		setSelectedUserId(u.id);
		syncDraftFromUser(u, installedPluginIds);
		setNotice(null);
		setError(null);
	};
	const jumpToUserTab = (u, tab) => {
		selectUser(u);
		setActiveTab(tab);
	};
	const openRowDropdown = (e, user) => {
		e.stopPropagation();
		if (rowMenu?.user.id === user.id) {
			setRowMenu(null);
			return;
		}
		const rect = e.currentTarget.getBoundingClientRect();
		const menuHeight = 166;
		setRowMenu({
			user,
			top: rect.bottom + menuHeight + 12 > window.innerHeight ? Math.max(8, rect.top - menuHeight - 4) : rect.bottom + 4,
			right: Math.max(8, window.innerWidth - rect.right)
		});
	};
	const handleCopyPath = async (path) => {
		if (!path) return;
		try {
			await navigator.clipboard.writeText(path);
			setError(null);
			setNotice(`已复制工作区路径：${path}`);
		} catch {
			setNotice(`工作区路径：${path}`);
		}
	};
	const applyTemplateToCreate = (tpl) => {
		setNewRole(tpl.role);
		setNewAllowShell(tpl.allowShell);
		setNewDeniedTools(tpl.denyHighRisk ? [...highRiskToolNames] : []);
		setNewDailyReq(String(tpl.dailyRequests));
		setNewDailyTok(String(tpl.dailyTokens));
		setNewMonthlyTok(String(tpl.monthlyTokens));
		setNewExpiresDate(tpl.expireDays ? daysFromNowDateInput(tpl.expireDays) : "");
	};
	const applyTemplateToDraft = (tpl) => {
		setDraftRole(tpl.role);
		setDraftAllowShell(tpl.allowShell);
		setDraftDeniedTools(tpl.denyHighRisk ? [...highRiskToolNames] : []);
		setDraftDailyReq(String(tpl.dailyRequests));
		setDraftDailyTok(String(tpl.dailyTokens));
		setDraftMonthlyTok(String(tpl.monthlyTokens));
		setDraftExpiresDate(tpl.expireDays ? daysFromNowDateInput(tpl.expireDays) : "");
		setNotice(`已套用「${tpl.label}」模板（记得点击右上角保存生效）`);
	};
	const filteredUsers = (0, react.useMemo)(() => {
		const q = searchQuery.trim().toLowerCase();
		return (overview?.users ?? []).filter((u) => {
			const expired = getExpiryMeta(u.expiresAt).kind === "expired";
			if (roleFilter !== "all" && u.role !== roleFilter) return false;
			if (statusFilter === "active" && (u.disabled || expired)) return false;
			if (statusFilter === "disabled" && !u.disabled) return false;
			if (statusFilter === "expired" && !expired) return false;
			if (!q) return true;
			return u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q) || (u.workspaceDir ?? "").toLowerCase().includes(q);
		});
	}, [
		overview?.users,
		searchQuery,
		roleFilter,
		statusFilter
	]);
	const pickerUsers = (0, react.useMemo)(() => {
		const q = pickerSearch.trim().toLowerCase();
		return (overview?.users ?? []).filter((u) => {
			if (!q) return true;
			return u.username.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
		});
	}, [overview?.users, pickerSearch]);
	const groupedTools = (0, react.useMemo)(() => {
		const q = toolSearch.trim().toLowerCase();
		const map = /* @__PURE__ */ new Map();
		for (const tool of overview?.tools ?? []) {
			if (q && !tool.name.toLowerCase().includes(q) && !(tool.description ?? "").toLowerCase().includes(q) && !(tool.category ?? "").toLowerCase().includes(q)) continue;
			const key = tool.category || "其他工具";
			const arr = map.get(key) ?? [];
			arr.push(tool);
			map.set(key, arr);
		}
		return [...map.entries()];
	}, [overview?.tools, toolSearch]);
	const modelProviders = (0, react.useMemo)(() => {
		const counts = /* @__PURE__ */ new Map();
		for (const m of overview?.models ?? []) {
			const p = m.provider || "other";
			counts.set(p, (counts.get(p) ?? 0) + 1);
		}
		return [...counts.entries()];
	}, [overview?.models]);
	const filteredModels = (0, react.useMemo)(() => {
		const q = modelSearch.trim().toLowerCase();
		return (overview?.models ?? []).filter((m) => {
			if (modelProviderFilter !== "all" && m.provider !== modelProviderFilter) return false;
			if (!q) return true;
			return m.label.toLowerCase().includes(q) || m.id.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q);
		});
	}, [
		overview?.models,
		modelSearch,
		modelProviderFilter
	]);
	const stats = (0, react.useMemo)(() => {
		const users = overview?.users ?? [];
		const activeCount = users.filter((u) => !u.disabled && getExpiryMeta(u.expiresAt).kind !== "expired").length;
		const adminCount = users.filter((u) => u.role === "admin").length;
		const todayRequests = users.reduce((sum, u) => sum + (u.usage?.daily.requests ?? 0), 0);
		const todayTokens = users.reduce((sum, u) => sum + (u.usage?.daily.totalTokens ?? 0), 0);
		const monthlyTokens = users.reduce((sum, u) => sum + (u.usage?.monthlyTokens ?? 0), 0);
		return {
			totalUsers: users.length,
			activeCount,
			adminCount,
			normalCount: users.length - adminCount,
			todayRequests,
			todayTokens,
			monthlyTokens,
			modelCount: overview?.models.length ?? 0,
			pluginCount: overview?.plugins.length ?? 0
		};
	}, [overview]);
	const toggleItem = (list, value, setter) => {
		if (list.includes(value)) setter(list.filter((item) => item !== value));
		else setter([...list, value]);
	};
	const handleBootstrap = async (e) => {
		e.preventDefault();
		if (initPassword !== initConfirm) {
			setError("两次输入的密码不一致");
			return;
		}
		setSubmitting(true);
		setError(null);
		try {
			await bootstrapAdmin({
				username: initUsername.trim(),
				password: initPassword,
				displayName: initDisplayName.trim() || "系统管理员"
			});
			setNotice("管理员账号初始化成功");
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "初始化失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleLogin = async (e) => {
		e.preventDefault();
		setSubmitting(true);
		setError(null);
		try {
			await loginWithPassword(initUsername.trim(), initPassword);
			if (isDesktopTransport()) {
				setInitPassword("");
				setSubmitting(false);
				await load();
			} else window.location.reload();
		} catch (err) {
			setError(err instanceof Error ? err.message : "登录失败");
			setSubmitting(false);
		}
	};
	const handleToggleGlobalEnabled = async () => {
		if (!overview) return;
		const next = !overview.config.enabled;
		if (!next && !window.confirm("确认临时停用多租户拦截？停用后将不再强制登录校验。")) return;
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			await setMultiTenancyEnabled(next);
			setNotice(next ? "已启用多租户权限管控" : "已临时停用多租户拦截");
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "切换失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleCreateUser = async (e) => {
		e.preventDefault();
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			const created = await createTenantUser({
				username: newUsername.trim(),
				displayName: newDisplayName.trim() || void 0,
				password: newPassword,
				role: newRole,
				allowShell: newAllowShell,
				allowedModels: [],
				allowedPlugins: [],
				allowedTools: [],
				deniedTools: newDeniedTools,
				expiresAt: fromDateInputValue(newExpiresDate),
				quota: {
					dailyRequests: Math.max(0, Number(newDailyReq) || 0),
					dailyTokens: Math.max(0, Number(newDailyTok) || 0),
					monthlyTokens: Math.max(0, Number(newMonthlyTok) || 0)
				}
			});
			setShowCreateModal(false);
			setNewUsername("");
			setNewDisplayName("");
			setNewPassword("");
			setNewRole("user");
			setNewAllowShell(false);
			setNewDeniedTools([]);
			setNewDailyReq("0");
			setNewDailyTok("0");
			setNewMonthlyTok("0");
			setNewExpiresDate("");
			setSelectedUserId(created.id);
			setNotice(`用户 ${created.displayName} (${created.username}) 创建成功，已自动初始化隔离工作区`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "创建用户失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleResetPassword = async (e) => {
		e.preventDefault();
		if (!resetPwdUser) return;
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			await updateTenantUser(resetPwdUser.id, { password: resetPwdValue });
			setNotice(`已重置 ${resetPwdUser.username} 的密码并强制下线旧会话`);
			setResetPwdUser(null);
			setResetPwdValue("");
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "重置密码失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleSavePermissions = async () => {
		if (!selectedUser) return;
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			await updateTenantUser(selectedUser.id, {
				role: draftRole,
				allowShell: draftAllowShell,
				expiresAt: fromDateInputValue(draftExpiresDate),
				deniedTools: draftDeniedTools,
				allowedTools: parseListInput(draftAllowedToolsText),
				quota: {
					dailyRequests: Math.max(0, Number(draftDailyReq) || 0),
					dailyTokens: Math.max(0, Number(draftDailyTok) || 0),
					monthlyTokens: Math.max(0, Number(draftMonthlyTok) || 0)
				}
			});
			setNotice(`已保存 ${selectedUser.displayName} 的角色、有效期与工具权限`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "保存权限失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleSaveQuotas = async () => {
		if (!selectedUser) return;
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			await updateTenantUser(selectedUser.id, {
				allowedModels: draftModels,
				quota: {
					dailyRequests: Math.max(0, Number(draftDailyReq) || 0),
					dailyTokens: Math.max(0, Number(draftDailyTok) || 0),
					monthlyTokens: Math.max(0, Number(draftMonthlyTok) || 0)
				}
			});
			setNotice(`已保存 ${selectedUser.displayName} 的模型白名单与 API 配额`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "保存配额失败");
		} finally {
			setSubmitting(false);
		}
	};
	const filteredKnowledgeBases = (0, react.useMemo)(() => {
		const q = kbSearch.trim().toLowerCase();
		return (overview?.knowledgeBases ?? []).filter((kb) => {
			if (!q) return true;
			return kb.name.toLowerCase().includes(q) || kb.id.toLowerCase().includes(q) || (kb.description ?? "").toLowerCase().includes(q);
		});
	}, [overview?.knowledgeBases, kbSearch]);
	const weknoraPluginId = (0, react.useMemo)(() => (overview?.plugins ?? []).find((p) => p.id.includes("weknora"))?.id ?? null, [overview?.plugins]);
	const showKnowledgeBaseSection = Boolean(overview?.weknoraAvailable || weknoraPluginId || (overview?.knowledgeBases?.length ?? 0) > 0 || (selectedUser?.allowedKnowledgeBases?.length ?? 0) > 0);
	const toggleKnowledgeBase = (kbId) => {
		const exists = draftKnowledgeBases.includes(kbId);
		setDraftKnowledgeBases(exists ? draftKnowledgeBases.filter((id) => id !== kbId) : [...draftKnowledgeBases, kbId]);
		if (!exists && weknoraPluginId && !draftPlugins.includes(weknoraPluginId)) setDraftPlugins([...draftPlugins, weknoraPluginId]);
	};
	const handleSavePlugins = async () => {
		if (!selectedUser) return;
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			const merged = Array.from(new Set([...draftPlugins, ...parseListInput(draftCustomPluginsText)]));
			await updateTenantUser(selectedUser.id, {
				allowedPlugins: merged,
				allowedKnowledgeBases: draftKnowledgeBases,
				weknoraAllowWrite: draftWeknoraAllowWrite
			});
			setNotice(`已保存 ${selectedUser.displayName} 的插件与知识库空间授权`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "保存插件与知识库授权失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleToggleDisable = async (u) => {
		setError(null);
		setNotice(null);
		try {
			await updateTenantUser(u.id, { disabled: !u.disabled });
			setNotice(u.disabled ? `已启用 ${u.username}` : `已禁用并踢下线 ${u.username}`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "操作失败");
		}
	};
	const handleRevoke = async (u) => {
		setError(null);
		setNotice(null);
		try {
			await revokeTenantUser(u.id);
			setNotice(`已吊销 ${u.username} 的全部登录会话`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "强制下线失败");
		}
	};
	const handleDelete = async (u) => {
		if (!window.confirm(`确认删除用户 "${u.username}"？其历史会话文件将保留在磁盘但无法再登录。`)) return;
		setError(null);
		setNotice(null);
		try {
			await deleteTenantUser(u.id);
			setNotice(`已删除用户 ${u.username}`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "删除失败");
		}
	};
	if (loading && !authStatus) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.workbench,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.wbBody,
			children: "正在加载多租户控制台…"
		})
	});
	if (authStatus?.desktopUnsupported) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.workbench,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.wbHeader,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.wbBrand,
				children: "多租户控制台 · Desktop 模式已休眠"
			})
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.wbBody,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DesktopUnsupportedNotice, {})
		})]
	});
	if (authStatus?.needsBootstrap) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.workbench,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.wbHeader,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.wbBrand,
				children: "多租户控制台 · 首次初始化"
			})
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.wbBody,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: { maxWidth: 540 },
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: styles_module_css_default.title,
						children: "初始化系统管理员"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: styles_module_css_default.subtitle,
						children: "初始化完成前不会拦截现有连接；创建管理员后，即可在本控制台集中管理用户、权限、API 额度、插件与登录页外观。"
					}),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.bannerError,
						style: { marginTop: 12 },
						children: error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: styles_module_css_default.card,
						style: { marginTop: 14 },
						onSubmit: (e) => void handleBootstrap(e),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.gridTwo,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "管理员用户名 *" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										value: initUsername,
										onChange: (e) => setInitUsername(e.target.value),
										required: true,
										minLength: 2
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "显示名称" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										value: initDisplayName,
										onChange: (e) => setInitDisplayName(e.target.value)
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "密码 * (至少 6 位)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										type: "password",
										value: initPassword,
										onChange: (e) => setInitPassword(e.target.value),
										required: true,
										minLength: 6
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "确认密码 *" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										type: "password",
										value: initConfirm,
										onChange: (e) => setInitConfirm(e.target.value),
										required: true,
										minLength: 6
									})]
								})
							]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.btnRow,
							style: { marginTop: 16 },
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "submit",
								className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
								disabled: submitting,
								children: submitting ? "初始化中…" : "创建管理员并启用多租户"
							})
						})]
					})
				]
			})
		})]
	});
	if (!authStatus?.authenticated) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.workbench,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.wbHeader,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.wbBrand,
				children: "多租户控制台 · 账号登录"
			})
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			className: styles_module_css_default.wbBody,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: { maxWidth: 400 },
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: styles_module_css_default.title,
						children: "登录多租户控制台"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: styles_module_css_default.subtitle,
						children: "请使用管理员账号登录以管理用户、工具权限、API 额度与登录页样式。"
					}),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.bannerError,
						style: { marginTop: 12 },
						children: error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: styles_module_css_default.card,
						style: { marginTop: 14 },
						onSubmit: (e) => void handleLogin(e),
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								style: { marginBottom: 12 },
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "用户名" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									value: initUsername,
									onChange: (e) => setInitUsername(e.target.value),
									required: true
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								style: { marginBottom: 16 },
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "密码" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "password",
									value: initPassword,
									onChange: (e) => setInitPassword(e.target.value),
									required: true
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "submit",
								className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
								disabled: submitting,
								children: submitting ? "登录中…" : "登录"
							})
						]
					})
				]
			})
		})]
	});
	if (authStatus.user?.role !== "admin") {
		const me = authStatus.user;
		const exp = getExpiryMeta(me?.expiresAt);
		const daily = me?.usage?.daily ?? {
			requests: 0,
			inputTokens: 0,
			outputTokens: 0,
			totalTokens: 0
		};
		const monthlyTokens = me?.usage?.monthlyTokens ?? 0;
		const trend = me?.usage?.trend ?? [];
		const dailyReqLimit = me?.quota.dailyRequests ?? 0;
		const dailyTokenLimit = me?.quota.dailyTokens ?? 0;
		const monthlyTokenLimit = me?.quota.monthlyTokens ?? 0;
		const reqPct = usageRatio(daily.requests, dailyReqLimit);
		const dailyTokenPct = usageRatio(daily.totalTokens, dailyTokenLimit);
		const monthlyTokenPct = usageRatio(monthlyTokens, monthlyTokenLimit);
		const remainingReqs = dailyReqLimit > 0 ? Math.max(0, dailyReqLimit - daily.requests) : null;
		const remainingDailyTokens = dailyTokenLimit > 0 ? Math.max(0, dailyTokenLimit - daily.totalTokens) : null;
		const remainingMonthlyTokens = monthlyTokenLimit > 0 ? Math.max(0, monthlyTokenLimit - monthlyTokens) : null;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.workbench,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.wbHeader,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.wbHeaderLeft,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.wbBrand,
						children: "我的账号与配额"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.wbTabs,
						role: "tablist",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							"aria-selected": subUserTab === "quota",
							className: `${styles_module_css_default.wbTab} ${subUserTab === "quota" ? styles_module_css_default.wbTabActive : ""}`,
							onClick: () => setSubUserTab("quota"),
							children: "账号与配额"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							role: "tab",
							"aria-selected": subUserTab === "feedback",
							className: `${styles_module_css_default.wbTab} ${subUserTab === "feedback" ? styles_module_css_default.wbTabActive : ""}`,
							onClick: () => setSubUserTab("feedback"),
							children: "问题反馈"
						})]
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.wbHeaderRight,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: styles_module_css_default.btn,
						onClick: () => void load(),
						disabled: loading,
						children: loading ? "刷新中…" : "刷新"
					})
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.wbBody,
				children: subUserTab === "feedback" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SubUserFeedbackTab, {}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(AccountSettingsCard, {
						user: me,
						description: `${me?.username ?? ""} · 有效期：${exp.label}`
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.wbStats,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.wbStatCard,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatLabel,
										children: "今日 API 调用"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: styles_module_css_default.wbStatValue,
										children: [daily.requests, " 次"]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatSub,
										children: dailyReqLimit > 0 ? `上限 ${dailyReqLimit} 次 · 剩余 ${remainingReqs} 次` : "日请求次数不限"
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.wbStatCard,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatLabel,
										children: "今日 Token 消耗"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatValue,
										children: formatNumber(daily.totalTokens)
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: styles_module_css_default.wbStatSub,
										children: [
											"输入 ",
											formatNumber(daily.inputTokens),
											" · 输出 ",
											formatNumber(daily.outputTokens)
										]
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.wbStatCard,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatLabel,
										children: "本月累计消耗"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatValue,
										children: formatNumber(monthlyTokens)
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatSub,
										children: monthlyTokenLimit > 0 ? `月上限 ${formatNumber(monthlyTokenLimit)} · 剩余 ${formatNumber(remainingMonthlyTokens ?? 0)}` : "月 Token 额度不限"
									})
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.wbStatCard,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatLabel,
										children: "授权与权限"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatValue,
										children: !me || me.allowedModels.length === 0 ? "全部模型" : `${me.allowedModels.length} 个模型`
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: styles_module_css_default.wbStatSub,
										children: [
											"Shell ",
											me?.allowShell ? "已开放" : "已禁用",
											" · ",
											me?.sessionCount ?? 0,
											" 会话"
										]
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.card,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.headerRow,
							style: { marginBottom: 12 },
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
								style: { fontSize: 13 },
								children: "个人额度使用情况"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: styles_module_css_default.subtitle,
								children: "配额由管理员统一分配与调整"
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							style: {
								display: "flex",
								flexDirection: "column",
								gap: 14
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									style: { marginBottom: 6 },
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: {
											fontSize: 12.5,
											fontWeight: 500
										},
										children: "今日请求次数"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: styles_module_css_default.subtitle,
										children: [
											daily.requests,
											" / ",
											dailyReqLimit > 0 ? `${dailyReqLimit} 次（已用 ${reqPct}%）` : "不限"
										]
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.wbProgressTrack,
									style: { width: "100%" },
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: progressClass(reqPct),
										style: { width: `${dailyReqLimit > 0 ? reqPct : daily.requests > 0 ? 12 : 0}%` }
									})
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									style: { marginBottom: 6 },
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: {
											fontSize: 12.5,
											fontWeight: 500
										},
										children: "今日 Token 额度"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: styles_module_css_default.subtitle,
										children: [
											formatNumber(daily.totalTokens),
											" /",
											" ",
											dailyTokenLimit > 0 ? `${formatNumber(dailyTokenLimit)}（已用 ${dailyTokenPct}% · 剩余 ${formatNumber(remainingDailyTokens ?? 0)}）` : "不限"
										]
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.wbProgressTrack,
									style: { width: "100%" },
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: progressClass(dailyTokenPct),
										style: { width: `${dailyTokenLimit > 0 ? dailyTokenPct : daily.totalTokens > 0 ? 12 : 0}%` }
									})
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									style: { marginBottom: 6 },
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: {
											fontSize: 12.5,
											fontWeight: 500
										},
										children: "本月 Token 额度"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: styles_module_css_default.subtitle,
										children: [
											formatNumber(monthlyTokens),
											" /",
											" ",
											monthlyTokenLimit > 0 ? `${formatNumber(monthlyTokenLimit)}（已用 ${monthlyTokenPct}% · 剩余 ${formatNumber(remainingMonthlyTokens ?? 0)}）` : "不限"
										]
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.wbProgressTrack,
									style: { width: "100%" },
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: progressClass(monthlyTokenPct),
										style: { width: `${monthlyTokenLimit > 0 ? monthlyTokenPct : monthlyTokens > 0 ? 12 : 0}%` }
									})
								})] })
							]
						})]
					}),
					trend.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsageTrendChart, {
						title: "我的用量趋势",
						series: trend
					}),
					me?.workspaceDir && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.card,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "专属隔离工作区" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: styles_module_css_default.mono,
							style: {
								margin: "6px 0 0",
								wordBreak: "break-all"
							},
							children: me.workspaceDir
						})]
					})
				] })
			})]
		});
	}
	const renderUserPicker = (metaRenderer) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.wbUserList,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.wbUserListHeader,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", {
				style: { fontSize: 12 },
				children: [
					"成员列表（",
					pickerUsers.length,
					"）"
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				className: styles_module_css_default.input,
				style: {
					height: 30,
					fontSize: 12
				},
				placeholder: "筛选用户名或姓名…",
				value: pickerSearch,
				onChange: (e) => setPickerSearch(e.target.value)
			})]
		}), pickerUsers.map((u) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
			type: "button",
			className: `${styles_module_css_default.wbUserItem} ${u.id === selectedUserId ? styles_module_css_default.wbUserItemActive : ""}`,
			onClick: () => selectUser(u),
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 9,
					minWidth: 0
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: styles_module_css_default.wbAvatar,
					children: (u.displayName || u.username).slice(0, 1).toUpperCase()
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: { minWidth: 0 },
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.ellipsis,
						style: {
							fontWeight: 600,
							fontSize: 12.5
						},
						children: u.displayName
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: `${styles_module_css_default.subtitle} ${styles_module_css_default.ellipsis}`,
						children: [
							u.username,
							" · ",
							metaRenderer(u)
						]
					})]
				})]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: `${styles_module_css_default.badge} ${u.role === "admin" ? "" : styles_module_css_default.badgeMuted}`,
				children: u.role === "admin" ? "管" : "子"
			})]
		}, u.id))]
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.workbench,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.wbHeader,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.wbHeaderLeft,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.wbBrand,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
							width: 16,
							height: 16,
							viewBox: "0 0 24 24",
							fill: "none",
							stroke: "currentColor",
							strokeWidth: 2,
							strokeLinecap: "round",
							strokeLinejoin: "round",
							"aria-hidden": "true",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M12 2L4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3z" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("circle", {
								cx: 12,
								cy: 11,
								r: 2.5
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "多租户控制台" })]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.wbTabs,
						role: "tablist",
						children: [
							["users", "用户管理"],
							["permissions", "权限与工具"],
							["quotas", "API 与额度"],
							["plugins", "插件开放范围"],
							["login-page", "登录页配置"],
							["feedback", "用户反馈"],
							["audit", "安全审计"]
						].map(([key, label]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "tab",
							"aria-selected": activeTab === key,
							className: `${styles_module_css_default.wbTab} ${activeTab === key ? styles_module_css_default.wbTabActive : ""}`,
							onClick: () => {
								setActiveTab(key);
								setNotice(null);
								setError(null);
							},
							children: [label, key === "feedback" && openFeedbackCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: styles_module_css_default.fbTabBadge,
								children: openFeedbackCount
							})]
						}, key))
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.btnRow,
					children: [
						overview && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: `${styles_module_css_default.btn} ${overview.config.enabled ? styles_module_css_default.btnStatusOn : styles_module_css_default.btnDanger}`,
							onClick: () => void handleToggleGlobalEnabled(),
							disabled: submitting,
							title: "点击切换多租户全局拦截状态",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: `${styles_module_css_default.dot} ${overview.config.enabled ? styles_module_css_default.dotOk : styles_module_css_default.dotDanger}` }), overview.config.enabled ? "管控已启用" : "管控已停用"]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
							onClick: () => {
								setError(null);
								setNotice(null);
								setShowCreateModal(true);
							},
							children: "+ 新增用户"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: styles_module_css_default.btn,
							onClick: () => void load(),
							disabled: loading,
							children: loading ? "刷新中…" : "刷新"
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.wbBody,
				children: [
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.bannerError,
						children: error
					}),
					notice && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.bannerOk,
						children: notice
					}),
					activeTab === "users" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbStats,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.wbStatCard,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbStatLabel,
											children: "账号总数"
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbStatValue,
											children: stats.totalUsers
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: styles_module_css_default.wbStatSub,
											children: [
												"有效 ",
												stats.activeCount,
												" · 管理员 ",
												stats.adminCount,
												" · 子用户 ",
												stats.normalCount
											]
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.wbStatCard,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbStatLabel,
											children: "今日 API 调用"
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: styles_module_css_default.wbStatValue,
											children: [formatNumber(stats.todayRequests), " 次"]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: styles_module_css_default.wbStatSub,
											children: [
												"今日消耗 ",
												formatNumber(stats.todayTokens),
												" tokens"
											]
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.wbStatCard,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbStatLabel,
											children: "本月累计消耗"
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbStatValue,
											children: formatNumber(stats.monthlyTokens)
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbStatSub,
											children: "Tokens（全员汇总）"
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.wbStatCard,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbStatLabel,
											children: "可分配资源"
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: styles_module_css_default.wbStatValue,
											children: [
												stats.modelCount,
												" 模型 · ",
												stats.pluginCount,
												" 插件"
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbStatSub,
											children: "支持模板快速分配与独立白名单"
										})
									]
								})
							]
						}),
						overview?.usageTrend && overview.usageTrend.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsageTrendChart, {
							title: "全员用量趋势",
							series: overview.usageTrend
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.card,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.wbToolbar,
								style: { marginBottom: 14 },
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.btnRow,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", {
											style: { fontSize: 13.5 },
											children: [
												"成员列表（",
												filteredUsers.length,
												"）"
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
											className: styles_module_css_default.select,
											style: {
												height: 30,
												fontSize: 12
											},
											value: roleFilter,
											onChange: (e) => setRoleFilter(e.target.value),
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "all",
													children: "全部角色"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "admin",
													children: "管理员"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "user",
													children: "普通子用户"
												})
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
											className: styles_module_css_default.select,
											style: {
												height: 30,
												fontSize: 12
											},
											value: statusFilter,
											onChange: (e) => setStatusFilter(e.target.value),
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "all",
													children: "全部状态"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "active",
													children: "正常"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "disabled",
													children: "已禁用"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
													value: "expired",
													children: "已过期"
												})
											]
										})
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.wbSearch,
									placeholder: "搜索用户名、姓名或工作区路径…",
									value: searchQuery,
									onChange: (e) => setSearchQuery(e.target.value)
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.tableWrap,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
									className: styles_module_css_default.table,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "成员" }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "角色 / 状态" }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "隔离工作区" }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "权限摘要" }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "用量（今日 / 本月）" }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
											style: { textAlign: "right" },
											children: "操作"
										})
									] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tbody", { children: [filteredUsers.map((u) => {
										const exp = getExpiryMeta(u.expiresAt);
										return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												style: {
													display: "flex",
													alignItems: "center",
													gap: 10
												},
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: styles_module_css_default.wbAvatar,
													children: (u.displayName || u.username).slice(0, 1).toUpperCase()
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													style: { fontWeight: 600 },
													children: u.displayName
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.subtitle,
													children: [
														u.username,
														" · ",
														u.sessionCount ?? 0,
														" 会话"
													]
												})] })]
											}) }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: styles_module_css_default.chipRow,
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: `${styles_module_css_default.badge} ${u.role === "admin" ? "" : styles_module_css_default.badgeMuted}`,
														children: u.role === "admin" ? "管理员" : "子用户"
													}),
													u.disabled ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeDanger}`,
														children: "已禁用"
													}) : exp.kind === "expired" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeDanger}`,
														children: "已过期"
													}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeSuccess}`,
														children: "正常"
													}),
													exp.kind === "warn" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeWarn}`,
														children: exp.label
													}),
													exp.kind === "ok" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeMuted}`,
														children: exp.label
													})
												]
											}) }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: styles_module_css_default.pathBtn,
												title: u.workspaceDir ? `${u.workspaceDir}（点击复制）` : "默认隔离目录",
												onClick: () => void handleCopyPath(u.workspaceDir),
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: `${styles_module_css_default.mono} ${styles_module_css_default.ellipsis}`,
													children: formatTailPath(u.workspaceDir)
												})
											}) }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: styles_module_css_default.chipRow,
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: styles_module_css_default.miniChip,
														children: [
															/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: `${styles_module_css_default.dot} ${u.allowShell ? styles_module_css_default.dotWarn : styles_module_css_default.dotMuted}` }),
															"Shell ",
															u.allowShell ? "开" : "关"
														]
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: styles_module_css_default.miniChip,
														children: ["模型 ", u.allowedModels.length === 0 ? "全部" : u.allowedModels.length]
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: styles_module_css_default.miniChip,
														children: ["插件 ", u.allowedPlugins.length === 0 ? "默认" : u.allowedPlugins.length]
													})
												]
											}) }),
											/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", {
												style: { fontVariantNumeric: "tabular-nums" },
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: u.usage ? `${u.usage.daily.requests} 次 / ${formatNumber(u.usage.daily.totalTokens)}` : "0 次 / 0" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.subtitle,
													children: ["月 ", formatNumber(u.usage?.monthlyTokens ?? 0)]
												})]
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
												style: { textAlign: "right" },
												children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.btnRow,
													style: {
														justifyContent: "flex-end",
														gap: 4
													},
													children: [
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: `${styles_module_css_default.btn} ${styles_module_css_default.btnGhost}`,
															onClick: () => jumpToUserTab(u, "permissions"),
															children: "权限"
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: `${styles_module_css_default.btn} ${styles_module_css_default.btnGhost}`,
															onClick: () => jumpToUserTab(u, "quotas"),
															children: "额度"
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: `${styles_module_css_default.btn} ${styles_module_css_default.btnGhost}`,
															onClick: () => jumpToUserTab(u, "plugins"),
															children: "插件"
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: `${styles_module_css_default.btn} ${styles_module_css_default.btnGhost}`,
															"aria-label": "更多操作",
															onClick: (e) => openRowDropdown(e, u),
															children: "⋯"
														})
													]
												})
											})
										] }, u.id);
									}), filteredUsers.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
										colSpan: 6,
										style: {
											textAlign: "center",
											padding: 28,
											opacity: .6
										},
										children: "没有匹配的成员账号"
									}) })] })]
								})
							})]
						})
					] }),
					activeTab === "permissions" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.wbSplit,
						children: [renderUserPicker((u) => u.allowShell ? "Shell 开" : "Shell 关"), selectedUser ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbDetailCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
										className: styles_module_css_default.title,
										children: [
											selectedUser.displayName,
											" (",
											selectedUser.username,
											") · 权限与工具管控"
										]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: styles_module_css_default.subtitle,
										children: "控制成员角色、账号有效期、本地终端权限以及具体工具黑白名单。"
									})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
										onClick: () => void handleSavePermissions(),
										disabled: submitting,
										children: submitting ? "保存中…" : "保存权限配置"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.templateBar,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										style: {
											fontSize: 12,
											fontWeight: 600
										},
										children: "快捷权限模板："
									}), PERMISSION_TEMPLATES.map((tpl) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										style: {
											height: 26,
											fontSize: 11.5
										},
										onClick: () => applyTemplateToDraft(tpl),
										children: tpl.label
									}, tpl.id))]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.gridTwo,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.field,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "账号角色" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
											className: styles_module_css_default.select,
											value: draftRole,
											onChange: (e) => setDraftRole(e.target.value),
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: "user",
												children: "普通子用户（受限隔离）"
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
												value: "admin",
												children: "系统管理员（全局管理权限）"
											})]
										})]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.field,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "账号有效期（留空表示永久有效）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.btnRow,
											style: { flexWrap: "nowrap" },
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													className: styles_module_css_default.input,
													style: { flex: 1 },
													type: "date",
													value: draftExpiresDate,
													onChange: (e) => setDraftExpiresDate(e.target.value)
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													className: styles_module_css_default.btn,
													onClick: () => setDraftExpiresDate(""),
													children: "永久"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													className: styles_module_css_default.btn,
													onClick: () => setDraftExpiresDate(daysFromNowDateInput(7)),
													children: "7天"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													className: styles_module_css_default.btn,
													onClick: () => setDraftExpiresDate(daysFromNowDateInput(30)),
													children: "30天"
												})
											]
										})]
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "本地 Shell / Terminal 权限" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.switchRow,
										role: "switch",
										"aria-checked": draftAllowShell,
										tabIndex: 0,
										onClick: () => setDraftAllowShell((v) => !v),
										onKeyDown: (e) => {
											if (e.key === "Enter" || e.key === " ") {
												e.preventDefault();
												setDraftAllowShell((v) => !v);
											}
										},
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: { fontSize: 12.5 },
											children: "允许使用 bash / pwsh / terminal 等高危终端工具"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: `${styles_module_css_default.switchTrack} ${draftAllowShell ? styles_module_css_default.switchTrackOn : ""}`,
											children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { className: `${styles_module_css_default.switchThumb} ${draftAllowShell ? styles_module_css_default.switchThumbOn : ""}` })
										})]
									})]
								}),
								draftRole === "admin" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.bannerInfo,
									children: "提示：管理员默认拥有全部工具权限（下方显式勾选的黑名单除外）。"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.wbSection,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.headerRow,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h4", {
											className: styles_module_css_default.wbSectionTitle,
											children: [
												"禁用工具黑名单（已禁 ",
												draftDeniedTools.length,
												" 项）"
											]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.subtitle,
											children: "点击勾选即可对该成员隐藏并强制拦截"
										})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.btnRow,
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													className: styles_module_css_default.wbSearch,
													style: {
														minWidth: 170,
														height: 28
													},
													placeholder: "搜索工具名…",
													value: toolSearch,
													onChange: (e) => setToolSearch(e.target.value)
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													className: styles_module_css_default.btn,
													onClick: () => setDraftDeniedTools([...highRiskToolNames]),
													children: "一键禁用高危"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													className: styles_module_css_default.btn,
													onClick: () => setDraftDeniedTools([]),
													children: "清空"
												})
											]
										})]
									}), groupedTools.length > 0 ? groupedTools.map(([category, list]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.toolGroup,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: styles_module_css_default.toolGroupTitle,
											children: category
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: styles_module_css_default.toolGrid,
											children: list.map((t) => {
												const denied = draftDeniedTools.includes(t.name);
												return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
													className: `${styles_module_css_default.toolChip} ${denied ? styles_module_css_default.toolChipDenied : ""}`,
													title: t.description || t.name,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														style: {
															display: "inline-flex",
															alignItems: "center",
															gap: 7,
															minWidth: 0
														},
														children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
															type: "checkbox",
															checked: denied,
															onChange: () => toggleItem(draftDeniedTools, t.name, setDraftDeniedTools)
														}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
															className: styles_module_css_default.toolChipName,
															children: t.name
														})]
													}), t.highRisk && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeDanger}`,
														children: "高危"
													})]
												}, t.name);
											})
										})]
									}, category)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: styles_module_css_default.subtitle,
										children: "未匹配到已注册工具。"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.wbSection,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.field,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "工具白名单（可选，每行一个工具名或前缀通配如 `weknora_*`；留空表示允许除黑名单外的所有工具）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
											className: styles_module_css_default.textarea,
											value: draftAllowedToolsText,
											onChange: (e) => setDraftAllowedToolsText(e.target.value),
											placeholder: "例如：\nread_file\nweknora_*"
										})]
									})
								})
							]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.wbDetailCard,
							children: "请先在左侧选择一名成员"
						})]
					}),
					activeTab === "quotas" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.wbSplit,
						children: [renderUserPicker((u) => u.allowedModels.length === 0 ? "全部模型" : `${u.allowedModels.length} 模型`), selectedUser ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbDetailCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
										className: styles_module_css_default.title,
										children: [
											selectedUser.displayName,
											" (",
											selectedUser.username,
											") · API 模型与配额"
										]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: styles_module_css_default.subtitle,
										children: "公司级 API Key 对子用户完全隐藏，在此按成员分配可用模型白名单及日/月消耗上限。"
									})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
										onClick: () => void handleSaveQuotas(),
										disabled: submitting,
										children: submitting ? "保存中…" : "保存模型与额度"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.quotaGrid,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.quotaCard,
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.headerRow,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: styles_module_css_default.wbStatLabel,
														children: "今日请求次数"
													}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: styles_module_css_default.mono,
														children: [
															selectedUser.usage?.daily.requests ?? 0,
															" / ",
															Number(draftDailyReq) > 0 ? draftDailyReq : "不限"
														]
													})]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: styles_module_css_default.wbProgressTrack,
													children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														className: progressClass(usageRatio(selectedUser.usage?.daily.requests ?? 0, Number(draftDailyReq) || 0)),
														style: { width: `${usageRatio(selectedUser.usage?.daily.requests ?? 0, Number(draftDailyReq) || 0)}%` }
													})
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.field,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日请求上限（0 = 不限）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
														className: styles_module_css_default.input,
														type: "number",
														min: 0,
														value: draftDailyReq,
														onChange: (e) => setDraftDailyReq(e.target.value)
													})]
												})
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.quotaCard,
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.headerRow,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: styles_module_css_default.wbStatLabel,
														children: "今日 Token 消耗"
													}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: styles_module_css_default.mono,
														children: [
															formatNumber(selectedUser.usage?.daily.totalTokens ?? 0),
															" /",
															" ",
															Number(draftDailyTok) > 0 ? formatNumber(Number(draftDailyTok)) : "不限"
														]
													})]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: styles_module_css_default.wbProgressTrack,
													children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														className: progressClass(usageRatio(selectedUser.usage?.daily.totalTokens ?? 0, Number(draftDailyTok) || 0)),
														style: { width: `${usageRatio(selectedUser.usage?.daily.totalTokens ?? 0, Number(draftDailyTok) || 0)}%` }
													})
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.field,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日 Token 上限（0 = 不限）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
														className: styles_module_css_default.input,
														type: "number",
														min: 0,
														value: draftDailyTok,
														onChange: (e) => setDraftDailyTok(e.target.value)
													})]
												})
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.quotaCard,
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.headerRow,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
														className: styles_module_css_default.wbStatLabel,
														children: "本月 Token 消耗"
													}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														className: styles_module_css_default.mono,
														children: [
															formatNumber(selectedUser.usage?.monthlyTokens ?? 0),
															" /",
															" ",
															Number(draftMonthlyTok) > 0 ? formatNumber(Number(draftMonthlyTok)) : "不限"
														]
													})]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: styles_module_css_default.wbProgressTrack,
													children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														className: progressClass(usageRatio(selectedUser.usage?.monthlyTokens ?? 0, Number(draftMonthlyTok) || 0)),
														style: { width: `${usageRatio(selectedUser.usage?.monthlyTokens ?? 0, Number(draftMonthlyTok) || 0)}%` }
													})
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: styles_module_css_default.field,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每月 Token 上限（0 = 不限）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
														className: styles_module_css_default.input,
														type: "number",
														min: 0,
														value: draftMonthlyTok,
														onChange: (e) => setDraftMonthlyTok(e.target.value)
													})]
												})
											]
										})
									]
								}),
								selectedUser.usage?.trend && selectedUser.usage.trend.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UsageTrendChart, {
									title: `${selectedUser.displayName} 近期消耗趋势`,
									series: selectedUser.usage.trend
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.wbSection,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.headerRow,
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h4", {
												className: styles_module_css_default.wbSectionTitle,
												children: [
													"可用模型白名单（",
													draftModels.length === 0 ? "不限 · 全部可用" : `已选 ${draftModels.length} 个`,
													"）"
												]
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
												className: styles_module_css_default.subtitle,
												children: "不勾选任何模型时，默认允许使用管理员已配置的全部模型。"
											})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												className: styles_module_css_default.btnRow,
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
														className: styles_module_css_default.wbSearch,
														style: {
															minWidth: 180,
															height: 28
														},
														placeholder: "搜索模型名称或 ID…",
														value: modelSearch,
														onChange: (e) => setModelSearch(e.target.value)
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
														type: "button",
														className: styles_module_css_default.btn,
														onClick: () => setDraftModels(filteredModels.map((m) => m.id)),
														children: "全选当前"
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
														type: "button",
														className: styles_module_css_default.btn,
														onClick: () => setDraftModels([]),
														children: "不限（清空）"
													})
												]
											})]
										}),
										modelProviders.length > 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.filterPills,
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												className: `${styles_module_css_default.filterPill} ${modelProviderFilter === "all" ? styles_module_css_default.filterPillActive : ""}`,
												onClick: () => setModelProviderFilter("all"),
												children: [
													"全部 (",
													overview?.models.length ?? 0,
													")"
												]
											}), modelProviders.map(([provider, count]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
												type: "button",
												className: `${styles_module_css_default.filterPill} ${modelProviderFilter === provider ? styles_module_css_default.filterPillActive : ""}`,
												onClick: () => setModelProviderFilter(provider),
												children: [
													provider,
													" (",
													count,
													")"
												]
											}, provider))]
										}),
										filteredModels.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: styles_module_css_default.wbPluginGrid,
											children: filteredModels.map((m) => {
												const checked = draftModels.includes(m.id);
												return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
													className: `${styles_module_css_default.wbPluginCard} ${checked ? styles_module_css_default.wbPluginCardActive : ""}`,
													title: `${m.label}\n${m.id}`,
													children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
														style: {
															minWidth: 0,
															flex: 1
														},
														children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
															className: styles_module_css_default.ellipsis,
															style: {
																fontWeight: 600,
																fontSize: 12.5
															},
															children: m.label
														}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
															className: `${styles_module_css_default.mono} ${styles_module_css_default.ellipsis}`,
															children: m.id
														})]
													}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
														type: "checkbox",
														checked,
														onChange: () => toggleItem(draftModels, m.id, setDraftModels)
													})]
												}, m.id);
											})
										}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: styles_module_css_default.subtitle,
											children: "没有匹配的可用模型，请调整搜索条件或先在设置中配置模型提供方。"
										})
									]
								})
							]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.wbDetailCard,
							children: "请先在左侧选择一名成员"
						})]
					}),
					activeTab === "plugins" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.wbSplit,
						children: [renderUserPicker((u) => {
							const pluginLabel = u.allowedPlugins.length === 0 ? "未额外开放" : `${u.allowedPlugins.length} 插件`;
							if (!showKnowledgeBaseSection) return pluginLabel;
							return `${pluginLabel} · ${u.role === "admin" ? "全库" : (u.allowedKnowledgeBases?.length ?? 0) === 0 ? "0 库" : `${u.allowedKnowledgeBases?.length ?? 0} 库`}`;
						}), selectedUser ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbDetailCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
										className: styles_module_css_default.title,
										children: [
											selectedUser.displayName,
											" (",
											selectedUser.username,
											") · 插件与知识库授权"
										]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: styles_module_css_default.subtitle,
										children: "选择向该成员开放的已安装扩展插件、Remote 动作命名空间以及 WeKnora 知识库空间授权。"
									})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
										onClick: () => void handleSavePlugins(),
										disabled: submitting,
										children: submitting ? "保存中…" : "保存插件与知识库授权"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									style: { marginBottom: 10 },
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h4", {
										className: styles_module_css_default.wbSectionTitle,
										children: [
											"已安装插件列表（",
											overview?.plugins.length ?? 0,
											"）"
										]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.btnRow,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: styles_module_css_default.btn,
											onClick: () => setDraftPlugins((overview?.plugins ?? []).map((p) => p.id)),
											children: "全部开放"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: styles_module_css_default.btn,
											onClick: () => setDraftPlugins([]),
											children: "全部取消"
										})]
									})]
								}), (overview?.plugins ?? []).length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.wbPluginGrid,
									children: (overview?.plugins ?? []).map((p) => {
										const checked = draftPlugins.includes(p.id);
										return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
											className: `${styles_module_css_default.wbPluginCard} ${checked ? styles_module_css_default.wbPluginCardActive : ""}`,
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												style: {
													minWidth: 0,
													flex: 1
												},
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														className: styles_module_css_default.ellipsis,
														style: {
															fontWeight: 600,
															fontSize: 12.5
														},
														children: p.name
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														className: `${styles_module_css_default.mono} ${styles_module_css_default.ellipsis}`,
														children: p.id
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														style: { marginTop: 6 },
														children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
															className: `${styles_module_css_default.badge} ${p.enabled ? styles_module_css_default.badgeSuccess : styles_module_css_default.badgeMuted}`,
															children: p.enabled ? "实例已启用" : "实例未启用"
														})
													})
												]
											}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked,
												onChange: () => toggleItem(draftPlugins, p.id, setDraftPlugins)
											})]
										}, p.id);
									})
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: styles_module_css_default.subtitle,
									children: "当前未检测到可扩展的第三方插件列表，可在下方手动添加 Remote 动作白名单。"
								})] }),
								showKnowledgeBaseSection && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.wbSection,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.headerRow,
										style: { marginBottom: 10 },
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h4", {
											className: styles_module_css_default.wbSectionTitle,
											children: [
												"WeKnora 知识库空间授权（",
												selectedUser.role === "admin" ? "管理员 · 全部空间可用" : `已授权 ${draftKnowledgeBases.length}/${overview?.knowledgeBases?.length ?? 0} 个空间`,
												"）"
											]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.subtitle,
											children: selectedUser.role === "admin" ? "系统管理员默认拥有全部 WeKnora 知识库空间的读写及插件配置权限。" : "按最小权限原则：未勾选任何知识库空间时，该成员将无法查看、检索或问答任何知识库。"
										})] }), selectedUser.role !== "admin" && (overview?.knowledgeBases?.length ?? 0) > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.btnRow,
											children: [
												(overview?.knowledgeBases?.length ?? 0) > 4 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													className: styles_module_css_default.wbSearch,
													style: {
														minWidth: 160,
														height: 28
													},
													placeholder: "搜索知识库名称…",
													value: kbSearch,
													onChange: (e) => setKbSearch(e.target.value)
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													className: styles_module_css_default.btn,
													onClick: () => {
														const allIds = filteredKnowledgeBases.map((kb) => kb.id);
														setDraftKnowledgeBases(Array.from(new Set([...draftKnowledgeBases, ...allIds])));
														if (allIds.length > 0 && weknoraPluginId && !draftPlugins.includes(weknoraPluginId)) setDraftPlugins([...draftPlugins, weknoraPluginId]);
													},
													children: "全选当前"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													type: "button",
													className: styles_module_css_default.btn,
													onClick: () => setDraftKnowledgeBases([]),
													children: "清空授权"
												})
											]
										})]
									}), selectedUser.role !== "admin" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [filteredKnowledgeBases.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: styles_module_css_default.wbPluginGrid,
										children: filteredKnowledgeBases.map((kb) => {
											const checked = draftKnowledgeBases.includes(kb.id);
											return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
												className: `${styles_module_css_default.wbPluginCard} ${checked ? styles_module_css_default.wbPluginCardActive : ""}`,
												title: kb.description ? `${kb.name}\n${kb.description}` : kb.name,
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													style: {
														minWidth: 0,
														flex: 1
													},
													children: [
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
															className: styles_module_css_default.ellipsis,
															style: {
																fontWeight: 600,
																fontSize: 12.5
															},
															children: kb.name
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
															className: `${styles_module_css_default.mono} ${styles_module_css_default.ellipsis}`,
															children: kb.id
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
															style: {
																marginTop: 6,
																display: "flex",
																gap: 6,
																flexWrap: "wrap"
															},
															children: [kb.type && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
																className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeMuted}`,
																children: kb.type === "faq" ? "FAQ 库" : "文档库"
															}), typeof kb.knowledgeCount === "number" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
																className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeMuted}`,
																children: [kb.knowledgeCount, " 篇"]
															})]
														})
													]
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													type: "checkbox",
													checked,
													onChange: () => toggleKnowledgeBase(kb.id)
												})]
											}, kb.id);
										})
									}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: styles_module_css_default.subtitle,
										children: overview?.weknoraAvailable ? "未检测到可用知识库空间，请先在「设置 → WeKnora 知识库」完成服务地址与 API Key 配置。" : "当前未连接到 WeKnora 知识库插件服务。"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
										style: {
											display: "inline-flex",
											alignItems: "center",
											gap: 8,
											marginTop: 12,
											fontSize: 12.5,
											cursor: "pointer"
										},
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
											type: "checkbox",
											checked: draftWeknoraAllowWrite,
											onChange: (e) => setDraftWeknoraAllowWrite(e.target.checked)
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "允许在已授权知识库内写入（上传文件 / 网页导入 / 笔记入库 / 标签管理与删除；同时受全局只读保护约束）" })]
									})] })]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.wbSection,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.field,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "自定义开放的插件 Remote 动作（每行一条，格式 `namespace/method`，例如 `weknora/query`）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
											className: styles_module_css_default.textarea,
											value: draftCustomPluginsText,
											onChange: (e) => setDraftCustomPluginsText(e.target.value),
											placeholder: "每行输入一条自定义插件 ID 或 Remote 动作名…"
										})]
									})
								})
							]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.wbDetailCard,
							children: "请先在左侧选择一名成员"
						})]
					}),
					activeTab === "login-page" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(LoginPageSettingsTab, {
						initialConfig: overview?.loginPage ?? DEFAULT_LOGIN_PAGE_CONFIG,
						onSaved: (saved) => {
							setOverview((prev) => prev ? {
								...prev,
								loginPage: saved
							} : prev);
						},
						onError: (msg) => {
							setNotice(null);
							setError(msg);
						},
						onNotice: (msg) => {
							setError(null);
							setNotice(msg);
						}
					}),
					activeTab === "feedback" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AdminFeedbackTab, {
						onOpenCountChange: setOpenFeedbackCount,
						onError: (msg) => {
							setNotice(null);
							setError(msg);
						},
						onNotice: (msg) => {
							setError(null);
							setNotice(msg);
						}
					}),
					activeTab === "audit" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AuditLogsTab, { logs: overview?.auditLogs ?? [] })
				]
			}),
			rowMenu && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.menuDropdownFixed,
				style: {
					top: rowMenu.top,
					right: rowMenu.right
				},
				onClick: (e) => e.stopPropagation(),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: styles_module_css_default.menuItem,
						onClick: () => {
							const target = rowMenu.user;
							setRowMenu(null);
							setResetPwdUser(target);
							setResetPwdValue("");
						},
						children: "重置密码"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: styles_module_css_default.menuItem,
						onClick: () => {
							const target = rowMenu.user;
							setRowMenu(null);
							handleRevoke(target);
						},
						children: "强制下线"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: styles_module_css_default.menuItem,
						onClick: () => {
							const target = rowMenu.user;
							setRowMenu(null);
							handleToggleDisable(target);
						},
						children: rowMenu.user.disabled ? "重新启用" : "禁用账号"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { className: styles_module_css_default.menuDivider }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.menuItem} ${styles_module_css_default.menuItemDanger}`,
						onClick: () => {
							const target = rowMenu.user;
							setRowMenu(null);
							handleDelete(target);
						},
						children: "删除用户"
					})
				]
			}),
			showCreateModal && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.overlayBackdrop,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
					className: styles_module_css_default.modalCard,
					onSubmit: (e) => void handleCreateUser(e),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.headerRow,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
								className: styles_module_css_default.title,
								children: "新增成员账号"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: `${styles_module_css_default.btn} ${styles_module_css_default.btnGhost}`,
								onClick: () => setShowCreateModal(false),
								children: "关闭"
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: styles_module_css_default.subtitle,
							children: "支持一键套用权限模板，普通子用户默认分配独立隔离工作区。"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.templateBar,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									fontSize: 11.5,
									fontWeight: 600
								},
								children: "套用模板："
							}), PERMISSION_TEMPLATES.map((tpl) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: styles_module_css_default.btn,
								style: {
									height: 24,
									fontSize: 11
								},
								onClick: () => applyTemplateToCreate(tpl),
								children: tpl.label
							}, tpl.id))]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.gridTwo,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "用户名 *" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										value: newUsername,
										onChange: (e) => setNewUsername(e.target.value),
										required: true,
										minLength: 2,
										placeholder: "如 zhangsan",
										autoFocus: true
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "显示名称" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										value: newDisplayName,
										onChange: (e) => setNewDisplayName(e.target.value),
										placeholder: "如 张三"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "初始密码 * (至少 6 位)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										type: "password",
										value: newPassword,
										onChange: (e) => setNewPassword(e.target.value),
										required: true,
										minLength: 6
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "角色" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
										className: styles_module_css_default.select,
										value: newRole,
										onChange: (e) => setNewRole(e.target.value),
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "user",
											children: "普通子用户"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
											value: "admin",
											children: "管理员"
										})]
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日请求上限 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										type: "number",
										min: 0,
										value: newDailyReq,
										onChange: (e) => setNewDailyReq(e.target.value)
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日 Token 上限 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										type: "number",
										min: 0,
										value: newDailyTok,
										onChange: (e) => setNewDailyTok(e.target.value)
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每月 Token 上限 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										type: "number",
										min: 0,
										value: newMonthlyTok,
										onChange: (e) => setNewMonthlyTok(e.target.value)
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "账号有效期（留空永久）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										className: styles_module_css_default.input,
										type: "date",
										value: newExpiresDate,
										onChange: (e) => setNewExpiresDate(e.target.value)
									})]
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: styles_module_css_default.checkItem,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: newAllowShell,
								onChange: (e) => setNewAllowShell(e.target.checked)
							}), "允许使用本地 Shell / Terminal 工具（高危，建议仅对受信任研发开放）"]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.btnRow,
							style: { justifyContent: "flex-end" },
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: styles_module_css_default.btn,
								onClick: () => setShowCreateModal(false),
								children: "取消"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "submit",
								className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
								disabled: submitting,
								children: submitting ? "创建中…" : "确认创建"
							})]
						})
					]
				})
			}),
			resetPwdUser && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.overlayBackdrop,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
					className: styles_module_css_default.modalCard,
					style: { maxWidth: 400 },
					onSubmit: (e) => void handleResetPassword(e),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.headerRow,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
								className: styles_module_css_default.title,
								children: "重置登录密码"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: `${styles_module_css_default.btn} ${styles_module_css_default.btnGhost}`,
								onClick: () => setResetPwdUser(null),
								children: "关闭"
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
							className: styles_module_css_default.subtitle,
							children: [
								"目标账号：",
								resetPwdUser.displayName,
								" (",
								resetPwdUser.username,
								")。重置后将自动踢下线旧会话。"
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "新密码 *（至少 6 位）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								type: "password",
								value: resetPwdValue,
								onChange: (e) => setResetPwdValue(e.target.value),
								required: true,
								minLength: 6,
								autoFocus: true
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.btnRow,
							style: { justifyContent: "flex-end" },
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: styles_module_css_default.btn,
								onClick: () => setResetPwdUser(null),
								children: "取消"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "submit",
								className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
								disabled: submitting,
								children: submitting ? "提交中…" : "确认重置"
							})]
						})
					]
				})
			})
		]
	});
}

//#endregion
//#region src/client/index.ts
const name = "dsh-multi-tenancy";
const inject = ["slots"];
const WORKBENCH_PANEL_ID = "multi-tenancy-console";
/** 始终允许普通子用户看到的内置核心面板 ID（不包含仅管理员可见的 plugins 插件市场） */
const SUBUSER_CORE_PANEL_IDS = new Set([
	WORKBENCH_PANEL_ID,
	"automations",
	"code-review",
	"review"
]);
function normalizeToken(raw) {
	return raw.trim().toLowerCase().replace(/^@[^/]+\//, "").replace(/^dsh-/, "").replace(/-panel$/, "").replace(/-visual$/, "");
}
function isSidebarPanelAllowedForSubUser(panelId, user) {
	const id = panelId.trim().toLowerCase();
	if (!id) return false;
	if (id === "plugins") return false;
	if (SUBUSER_CORE_PANEL_IDS.has(id)) return true;
	const panelNorm = normalizeToken(id);
	for (const rawEntry of user.allowedPlugins) {
		const entry = rawEntry.trim().toLowerCase();
		if (!entry) continue;
		if (entry === "*") return true;
		if (entry === id) return true;
		const entryNorm = normalizeToken(entry.split("/")[0] === entry ? entry : entry);
		if (entryNorm && panelNorm && (entryNorm === panelNorm || entryNorm.includes(panelNorm) || panelNorm.includes(entryNorm))) return true;
	}
	return false;
}
function MultiTenancySectionIcon(props) {
	const size = props.size ?? 16;
	return (0, react.createElement)("svg", {
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 2,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": true
	}, (0, react.createElement)("path", { d: "M12 2L4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3z" }), (0, react.createElement)("circle", {
		cx: 12,
		cy: 11,
		r: 2.5
	}));
}
function apply(ctx) {
	try {
		const slots = ctx.slots;
		if (!slots) return;
		const injectedUser = readInjectedUser();
		const isSubUser = Boolean(injectedUser && injectedUser.role !== "admin");
		if (isSubUser && injectedUser && typeof slots.entriesOfSlot === "function") {
			const origEntriesOfSlot = slots.entriesOfSlot.bind(slots);
			slots.entriesOfSlot = (slotName) => {
				const entries = origEntriesOfSlot(slotName);
				if (slotName !== "sidebar.panellist") return entries;
				return entries.filter((entry) => {
					return isSidebarPanelAllowedForSubUser(typeof entry?.options?.id === "string" ? entry.options.id : "", injectedUser);
				});
			};
		}
		slots.inject("main", () => slots.register({
			name: "main",
			key: WORKBENCH_PANEL_ID
		}, TenantWorkbench));
		slots.inject("sidebar.panellist", () => slots.register({
			name: "sidebar.panellist",
			id: WORKBENCH_PANEL_ID,
			order: 29,
			label: () => isSubUser ? "我的账号与配额" : "多租户控制台"
		}, MultiTenancySectionIcon));
		slots.inject("shell.overlay", () => slots.register({
			name: "shell.overlay",
			id: "multi-tenancy-login-overlay",
			order: 100
		}, LoginOverlay));
		slots.inject("settings.section", () => slots.register({
			name: "settings.section",
			id: "multi-tenancy-admin",
			order: 45,
			label: () => "账号与多租户"
		}, AdminPanel));
		slots.inject("settings.section.icon", () => slots.register({
			name: "settings.section.icon",
			id: "multi-tenancy-admin",
			order: 45
		}, MultiTenancySectionIcon));
		slots.inject("settings.general.item", () => slots.register({
			name: "settings.general.item",
			id: "multi-tenancy-setup-card",
			order: 15
		}, SetupCard));
	} catch (error) {
		console.error("[dsh-multi-tenancy/client] init failed:", error);
	}
}

//#endregion
exports.apply = apply;
exports.inject = inject;
exports.name = name;
return module.exports; } });
//# sourceMappingURL=client.js.map