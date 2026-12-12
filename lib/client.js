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
	if (await resolveTransport() === "desktop") {
		const data = await rawJsonRequest(`${DESKTOP_AUTH_URL}?action=status`, { method: "GET" }, true);
		if (!data.authenticated) saveStoredDesktopToken(void 0);
		return data;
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

//#endregion
//#region \0dsh-css:src/client/styles.module.css.mjs
const css = ".zrYHWW_panel{flex-direction:column;gap:16px;padding:4px 0 24px;font-size:13px;line-height:1.5;display:flex}.zrYHWW_headerRow{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;display:flex}.zrYHWW_title{margin:0;font-size:16px;font-weight:600}.zrYHWW_subtitle{opacity:.72;margin:2px 0 0;font-size:12px}.zrYHWW_card{background:#8080800a;border:1px solid #80808040;border-radius:10px;padding:14px 16px}.zrYHWW_grid{grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;display:grid}.zrYHWW_field{flex-direction:column;gap:4px;display:flex}.zrYHWW_field label{opacity:.85;font-size:12px;font-weight:500}.zrYHWW_input,.zrYHWW_select{height:32px;color:inherit;background:0 0;border:1px solid #80808059;border-radius:6px;padding:0 10px;font-size:13px}.zrYHWW_btnRow{flex-wrap:wrap;align-items:center;gap:8px;display:flex}.zrYHWW_btn{height:30px;color:inherit;cursor:pointer;background:0 0;border:1px solid #80808059;border-radius:6px;padding:0 12px;font-size:12px;font-weight:500}.zrYHWW_btnPrimary{color:#fff;background:#2563eb;border-color:#2563eb}.zrYHWW_btnDanger{color:#dc2626;border-color:#dc262673}.zrYHWW_tableWrap{overflow-x:auto}.zrYHWW_table{border-collapse:collapse;width:100%;font-size:12px}.zrYHWW_table th,.zrYHWW_table td{text-align:left;vertical-align:middle;border-bottom:1px solid #8080802e;padding:8px 10px}.zrYHWW_badge{color:#2563eb;background:#2563eb24;border-radius:999px;align-items:center;padding:2px 7px;font-size:11px;font-weight:500;display:inline-flex}.zrYHWW_badgeMuted{color:inherit;opacity:.78;background:#80808029}.zrYHWW_badgeDanger{color:#dc2626;background:#dc262624}.zrYHWW_checkGrid{flex-wrap:wrap;gap:8px 14px;margin-top:6px;display:flex}.zrYHWW_checkItem{cursor:pointer;align-items:center;gap:5px;font-size:12px;display:inline-flex}.zrYHWW_bannerError{color:#dc2626;background:#dc26261f;border-radius:8px;padding:8px 12px;font-size:12px}.zrYHWW_bannerOk{color:#16a34a;background:#16a34a1f;border-radius:8px;padding:8px 12px;font-size:12px}.zrYHWW_footerWidget{align-items:center;gap:6px;font-size:12px;display:flex}.zrYHWW_userChip{text-overflow:ellipsis;white-space:nowrap;background:#8080801f;border-radius:6px;max-width:120px;padding:3px 8px;font-weight:500;overflow:hidden}.zrYHWW_overlayBackdrop{z-index:9999;backdrop-filter:blur(6px);pointer-events:auto;background:#0f172ab8;justify-content:center;align-items:center;padding:20px;display:flex;position:fixed;inset:0}.zrYHWW_overlayCard{background:var(--dsh-surface,#111827);width:100%;max-width:390px;color:var(--dsh-text,#f8fafc);border:1px solid #94a3b840;border-radius:14px;flex-direction:column;gap:14px;padding:24px;display:flex;box-shadow:0 24px 48px #00000073}.zrYHWW_modalCard{background:var(--dsw-alias-bg-base,var(--dsh-surface,#fff));width:100%;max-width:560px;max-height:86vh;color:var(--dsw-alias-text-primary,inherit);border:1px solid #80808047;border-radius:14px;flex-direction:column;gap:14px;padding:22px 24px;display:flex;overflow:auto;box-shadow:0 24px 48px #00000052}.zrYHWW_workbench{flex-direction:column;width:100%;height:100%;min-height:0;font-size:13px;line-height:1.5;display:flex;overflow:hidden}.zrYHWW_wbHeader{border-bottom:1px solid #80808033;flex-wrap:wrap;flex-shrink:0;justify-content:space-between;align-items:center;gap:12px;padding:12px 20px;display:flex}.zrYHWW_wbHeaderLeft{flex-wrap:wrap;align-items:center;gap:14px;display:flex}.zrYHWW_wbBrand{align-items:center;gap:8px;font-size:14px;font-weight:600;display:inline-flex}.zrYHWW_wbTabs{background:#80808014;border-radius:8px;align-items:center;gap:4px;padding:3px;display:inline-flex}.zrYHWW_wbTab{height:28px;color:inherit;opacity:.78;cursor:pointer;background:0 0;border:none;border-radius:6px;padding:0 12px;font-size:12px;font-weight:500;transition:background .15s,color .15s,opacity .15s}.zrYHWW_wbTab:hover{opacity:1;background:#8080801f}.zrYHWW_wbTabActive{opacity:1;color:#16a34a;background:#16a34a24;font-weight:600}.zrYHWW_wbBody{flex-direction:column;flex:1;gap:16px;min-height:0;padding:18px 20px 28px;display:flex;overflow:auto}.zrYHWW_wbStats{grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;display:grid}.zrYHWW_wbStatCard{background:#80808008;border:1px solid #80808033;border-radius:10px;flex-direction:column;gap:4px;padding:12px 14px;display:flex}.zrYHWW_wbStatLabel{opacity:.7;font-size:12px}.zrYHWW_wbStatValue{font-size:20px;font-weight:700;line-height:1.2}.zrYHWW_wbStatSub{opacity:.65;font-size:11px}.zrYHWW_wbToolbar{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;display:flex}.zrYHWW_wbSearch{min-width:220px;height:32px;color:inherit;background:0 0;border:1px solid #80808052;border-radius:6px;padding:0 10px;font-size:12px}.zrYHWW_wbSplit{grid-template-columns:260px minmax(0,1fr);align-items:start;gap:16px;display:grid}@media (width<=820px){.zrYHWW_wbSplit{grid-template-columns:1fr}}.zrYHWW_wbUserList{border:1px solid #80808038;border-radius:10px;flex-direction:column;display:flex;overflow:hidden}.zrYHWW_wbUserListHeader{background:#8080800a;border-bottom:1px solid #8080802e;flex-direction:column;gap:8px;padding:10px 12px;display:flex}.zrYHWW_wbUserItem{color:inherit;text-align:left;cursor:pointer;background:0 0;border:none;border-bottom:1px solid #8080801f;justify-content:space-between;align-items:center;gap:8px;width:100%;padding:10px 12px;display:flex}.zrYHWW_wbUserItem:last-child{border-bottom:none}.zrYHWW_wbUserItem:hover{background:#80808014}.zrYHWW_wbUserItemActive{background:#2563eb1a}.zrYHWW_wbAvatar{color:#2563eb;background:#2563eb29;border-radius:50%;flex-shrink:0;justify-content:center;align-items:center;width:28px;height:28px;font-size:12px;font-weight:600;display:inline-flex}.zrYHWW_wbDetailCard{background:#80808008;border:1px solid #80808038;border-radius:10px;flex-direction:column;gap:16px;padding:16px 18px;display:flex}.zrYHWW_wbSectionTitle{margin:0 0 6px;font-size:13px;font-weight:600}.zrYHWW_wbProgressTrack{background:#8080802e;border-radius:999px;width:100%;height:6px;margin-top:4px;overflow:hidden}.zrYHWW_wbProgressFill{background:#2563eb;border-radius:999px;height:100%;transition:width .2s}.zrYHWW_wbProgressWarn{background:#f59e0b}.zrYHWW_wbProgressDanger{background:#dc2626}.zrYHWW_wbPluginGrid{grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;display:grid}.zrYHWW_wbPluginCard{cursor:pointer;background:#80808005;border:1px solid #80808038;border-radius:8px;justify-content:space-between;align-items:flex-start;gap:10px;padding:10px 12px;display:flex}.zrYHWW_wbPluginCardActive{background:#2563eb12;border-color:#2563eb8c}.zrYHWW_btnSuccess{color:#fff;background:#16a34a;border-color:#16a34a}.zrYHWW_mono{opacity:.78;word-break:break-all;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px}";
const tagId = "dsh-multi-tenancy/styles.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "dsh-multi-tenancy";
	tag.dataset.pluginCss = tagId;
	tag.textContent = css;
	document.head.appendChild(tag);
}
var styles_module_css_default = {
	"wbUserItem": "zrYHWW_wbUserItem",
	"badgeMuted": "zrYHWW_badgeMuted",
	"select": "zrYHWW_select",
	"btn": "zrYHWW_btn",
	"wbPluginCard": "zrYHWW_wbPluginCard",
	"card": "zrYHWW_card",
	"wbHeader": "zrYHWW_wbHeader",
	"wbStatSub": "zrYHWW_wbStatSub",
	"wbBrand": "zrYHWW_wbBrand",
	"title": "zrYHWW_title",
	"overlayBackdrop": "zrYHWW_overlayBackdrop",
	"userChip": "zrYHWW_userChip",
	"workbench": "zrYHWW_workbench",
	"wbToolbar": "zrYHWW_wbToolbar",
	"table": "zrYHWW_table",
	"btnSuccess": "zrYHWW_btnSuccess",
	"wbStats": "zrYHWW_wbStats",
	"panel": "zrYHWW_panel",
	"wbStatCard": "zrYHWW_wbStatCard",
	"wbUserListHeader": "zrYHWW_wbUserListHeader",
	"subtitle": "zrYHWW_subtitle",
	"wbPluginCardActive": "zrYHWW_wbPluginCardActive",
	"btnRow": "zrYHWW_btnRow",
	"headerRow": "zrYHWW_headerRow",
	"badgeDanger": "zrYHWW_badgeDanger",
	"field": "zrYHWW_field",
	"wbPluginGrid": "zrYHWW_wbPluginGrid",
	"wbDetailCard": "zrYHWW_wbDetailCard",
	"wbUserList": "zrYHWW_wbUserList",
	"wbBody": "zrYHWW_wbBody",
	"badge": "zrYHWW_badge",
	"modalCard": "zrYHWW_modalCard",
	"bannerError": "zrYHWW_bannerError",
	"wbUserItemActive": "zrYHWW_wbUserItemActive",
	"wbProgressWarn": "zrYHWW_wbProgressWarn",
	"wbStatLabel": "zrYHWW_wbStatLabel",
	"input": "zrYHWW_input",
	"wbHeaderLeft": "zrYHWW_wbHeaderLeft",
	"tableWrap": "zrYHWW_tableWrap",
	"mono": "zrYHWW_mono",
	"wbSearch": "zrYHWW_wbSearch",
	"overlayCard": "zrYHWW_overlayCard",
	"grid": "zrYHWW_grid",
	"wbTab": "zrYHWW_wbTab",
	"wbProgressDanger": "zrYHWW_wbProgressDanger",
	"checkItem": "zrYHWW_checkItem",
	"wbProgressTrack": "zrYHWW_wbProgressTrack",
	"wbStatValue": "zrYHWW_wbStatValue",
	"bannerOk": "zrYHWW_bannerOk",
	"wbAvatar": "zrYHWW_wbAvatar",
	"wbProgressFill": "zrYHWW_wbProgressFill",
	"btnDanger": "zrYHWW_btnDanger",
	"footerWidget": "zrYHWW_footerWidget",
	"wbTabActive": "zrYHWW_wbTabActive",
	"btnPrimary": "zrYHWW_btnPrimary",
	"checkGrid": "zrYHWW_checkGrid",
	"wbTabs": "zrYHWW_wbTabs",
	"wbSplit": "zrYHWW_wbSplit",
	"wbSectionTitle": "zrYHWW_wbSectionTitle"
};

//#endregion
//#region src/client/AdminPanel.tsx
function AdminPanel() {
	const [authStatus, setAuthStatus] = (0, react.useState)(null);
	const [overview, setOverview] = (0, react.useState)(null);
	const [loading, setLoading] = (0, react.useState)(true);
	const [error, setError] = (0, react.useState)(null);
	const [notice, setNotice] = (0, react.useState)(null);
	const [editingUserId, setEditingUserId] = (0, react.useState)(null);
	const [initUsername, setInitUsername] = (0, react.useState)("admin");
	const [initDisplayName, setInitDisplayName] = (0, react.useState)("系统管理员");
	const [initPassword, setInitPassword] = (0, react.useState)("");
	const [initConfirm, setInitConfirm] = (0, react.useState)("");
	const [newUsername, setNewUsername] = (0, react.useState)("");
	const [newDisplayName, setNewDisplayName] = (0, react.useState)("");
	const [newPassword, setNewPassword] = (0, react.useState)("");
	const [newRole, setNewRole] = (0, react.useState)("user");
	const [newAllowShell, setNewAllowShell] = (0, react.useState)(false);
	const [newDailyReq, setNewDailyReq] = (0, react.useState)("0");
	const [newDailyTok, setNewDailyTok] = (0, react.useState)("0");
	const [newMonthlyTok, setNewMonthlyTok] = (0, react.useState)("0");
	const [submitting, setSubmitting] = (0, react.useState)(false);
	const [editModels, setEditModels] = (0, react.useState)([]);
	const [editPlugins, setEditPlugins] = (0, react.useState)([]);
	const [editDeniedTools, setEditDeniedTools] = (0, react.useState)([]);
	const [editAllowShell, setEditAllowShell] = (0, react.useState)(false);
	const [editDailyReq, setEditDailyReq] = (0, react.useState)("0");
	const [editDailyTok, setEditDailyTok] = (0, react.useState)("0");
	const [editMonthlyTok, setEditMonthlyTok] = (0, react.useState)("0");
	const [editNewPassword, setEditNewPassword] = (0, react.useState)("");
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
			setNotice("管理员账号初始化成功，正在刷新多租户控制台…");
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
	if (loading && !authStatus) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.panel,
		children: "正在加载多租户状态…"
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
					className: styles_module_css_default.grid,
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
					style: { marginTop: 12 },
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
				children: "请输入管理员账号密码以管理子用户与权限。"
			})] }),
			error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: error
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				className: styles_module_css_default.card,
				onSubmit: (e) => void handleInlineLogin(e),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.grid,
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
					style: { marginTop: 12 },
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
	if (authStatus.user?.role !== "admin") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.panel,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.card,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", { children: [
				"当前登录：",
				authStatus.user?.displayName,
				" (",
				authStatus.user?.username,
				")"
			] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "普通子用户无权修改全局多租户与插件权限配置，如需调整请联系系统管理员。"
			})]
		})
	});
	const startEdit = (u) => {
		setEditingUserId(u.id);
		setEditModels([...u.allowedModels]);
		setEditPlugins([...u.allowedPlugins]);
		setEditDeniedTools([...u.deniedTools]);
		setEditAllowShell(u.allowShell);
		setEditDailyReq(String(u.quota.dailyRequests));
		setEditDailyTok(String(u.quota.dailyTokens));
		setEditMonthlyTok(String(u.quota.monthlyTokens));
		setEditNewPassword("");
		setNotice(null);
		setError(null);
	};
	const toggleInList = (list, item, setter) => {
		if (list.includes(item)) setter(list.filter((x) => x !== item));
		else setter([...list, item]);
	};
	const handleCreate = async (e) => {
		e.preventDefault();
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			await createTenantUser({
				username: newUsername.trim(),
				displayName: newDisplayName.trim() || void 0,
				password: newPassword,
				role: newRole,
				allowShell: newAllowShell,
				allowedModels: [],
				allowedPlugins: [],
				allowedTools: [],
				deniedTools: [],
				quota: {
					dailyRequests: Math.max(0, Number(newDailyReq) || 0),
					dailyTokens: Math.max(0, Number(newDailyTok) || 0),
					monthlyTokens: Math.max(0, Number(newMonthlyTok) || 0)
				}
			});
			setNewUsername("");
			setNewDisplayName("");
			setNewPassword("");
			setNewRole("user");
			setNewAllowShell(false);
			setNotice("用户创建成功，已自动生成隔离工作区");
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "创建失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleSaveEdit = async (userId) => {
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			await updateTenantUser(userId, {
				allowShell: editAllowShell,
				allowedModels: editModels,
				allowedPlugins: editPlugins,
				deniedTools: editDeniedTools,
				...editNewPassword.trim() ? { password: editNewPassword.trim() } : {},
				quota: {
					dailyRequests: Math.max(0, Number(editDailyReq) || 0),
					dailyTokens: Math.max(0, Number(editDailyTok) || 0),
					monthlyTokens: Math.max(0, Number(editMonthlyTok) || 0)
				}
			});
			setEditingUserId(null);
			setNotice("用户权限与配额已保存并实时生效");
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "保存失败");
		} finally {
			setSubmitting(false);
		}
	};
	const handleToggleDisable = async (u) => {
		setError(null);
		setNotice(null);
		try {
			await updateTenantUser(u.id, { disabled: !u.disabled });
			setNotice(u.disabled ? `已重新启用 ${u.username}` : `已禁用并强制下线 ${u.username}`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "操作失败");
		}
	};
	const handleRevoke = async (u) => {
		setError(null);
		try {
			await revokeTenantUser(u.id);
			setNotice(`已吊销 ${u.username} 的全部登录会话`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "操作失败");
		}
	};
	const handleDelete = async (u) => {
		if (!window.confirm(`确认删除用户 "${u.username}"？其历史会话文件将保留在磁盘但无法再登录。`)) return;
		setError(null);
		try {
			await deleteTenantUser(u.id);
			setNotice(`已删除用户 ${u.username}`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "删除失败");
		}
	};
	const handleToggleEnabled = async (nextEnabled) => {
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			await setMultiTenancyEnabled(nextEnabled);
			setNotice(nextEnabled ? "多租户权限隔离已实时启用！子用户刷新页面后将严格按个人工作区、会话与权限隔离。" : "已暂停多租户权限拦截（当前所有访问回退为原生模式）。");
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "切换启用状态失败");
		} finally {
			setSubmitting(false);
		}
	};
	const editingUser = overview?.users.find((u) => u.id === editingUserId);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.panel,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.headerRow,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
					className: styles_module_css_default.title,
					children: "多租户与权限管理"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: styles_module_css_default.subtitle,
					children: "集中管理子用户账号、会话与工作区隔离、插件/工具授权以及统一模型 API 配额"
				})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.btnRow,
					children: [overview && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.btn} ${overview.config.enabled ? "" : styles_module_css_default.btnPrimary}`,
						onClick: () => void handleToggleEnabled(!overview.config.enabled),
						disabled: submitting,
						children: overview.config.enabled ? "暂停隔离" : "立即启用多租户隔离"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: styles_module_css_default.btn,
						onClick: () => void load(),
						disabled: loading,
						children: loading ? "刷新中…" : "刷新数据"
					})]
				})]
			}),
			overview && !overview.config.enabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.headerRow,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "多租户权限隔离当前处于【未启用】状态（enabled: false）" }), "： 子用户此时仍继承管理员完整权限，可看到全部工作区、会话和插件。请点击右侧按钮立即启用。"] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
						onClick: () => void handleToggleEnabled(true),
						disabled: submitting,
						children: "立即启用"
					})]
				})
			}),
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
				onSubmit: (e) => void handleCreate(e),
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.headerRow,
						style: { marginBottom: 10 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "新增用户" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: styles_module_css_default.subtitle,
							children: "普通子用户默认禁用本地 Shell 工具并分配独立工作区目录"
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.grid,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "用户名 *" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									value: newUsername,
									onChange: (e) => setNewUsername(e.target.value),
									placeholder: "如 zhangsan",
									required: true,
									minLength: 2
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
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "初始密码 * (≥6位)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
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
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日请求配额 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: newDailyReq,
									onChange: (e) => setNewDailyReq(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日 Token 配额 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: newDailyTok,
									onChange: (e) => setNewDailyTok(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每月 Token 配额 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: newMonthlyTok,
									onChange: (e) => setNewMonthlyTok(e.target.value)
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.headerRow,
						style: { marginTop: 12 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: styles_module_css_default.checkItem,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: newAllowShell,
								onChange: (e) => setNewAllowShell(e.target.checked)
							}), "允许使用本地 Shell/终端工具（高危，建议仅对受信任研发开放）"]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "submit",
							className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
							disabled: submitting,
							children: submitting ? "创建中…" : "创建用户"
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.card,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", {
					style: {
						display: "block",
						marginBottom: 10
					},
					children: [
						"账号列表（共 ",
						overview?.users.length ?? 0,
						" 人）"
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.tableWrap,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
						className: styles_module_css_default.table,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "用户" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "角色 / 状态" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "会话数" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "Shell 权限" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "模型限制" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "今日 / 本月用量" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "操作" })
						] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: (overview?.users ?? []).map((u) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: u.displayName }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.subtitle,
								children: u.username
							})] }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: `${styles_module_css_default.badge} ${u.role === "admin" ? "" : styles_module_css_default.badgeMuted}`,
									children: u.role === "admin" ? "管理员" : "子用户"
								}),
								" ",
								u.disabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeDanger}`,
									children: "已禁用"
								})
							] }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: u.sessionCount ?? 0 }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: u.allowShell ? "允许" : "禁用" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: u.allowedModels.length === 0 ? "全部模型" : `${u.allowedModels.length} 个模型` }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: u.usage ? `${u.usage.daily.requests} 次 / ${u.usage.daily.totalTokens} tok (月 ${u.usage.monthlyTokens})` : "-" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.btnRow,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										onClick: () => startEdit(u),
										children: "权限与配额"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										onClick: () => void handleRevoke(u),
										children: "踢下线"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										onClick: () => void handleToggleDisable(u),
										children: u.disabled ? "启用" : "禁用"
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: `${styles_module_css_default.btn} ${styles_module_css_default.btnDanger}`,
										onClick: () => void handleDelete(u),
										children: "删除"
									})
								]
							}) })
						] }, u.id)) })]
					})
				})]
			}),
			editingUser && overview && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.card,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.headerRow,
						style: { marginBottom: 12 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", { children: [
							"编辑权限与 API 分配：",
							editingUser.displayName,
							" (",
							editingUser.username,
							")"
						] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: styles_module_css_default.btn,
							onClick: () => setEditingUserId(null),
							children: "取消"
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.grid,
						style: { marginBottom: 12 },
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "重置密码（留空不修改）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "password",
									value: editNewPassword,
									onChange: (e) => setEditNewPassword(e.target.value),
									placeholder: "输入新密码 (≥6位)"
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日请求上限 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: editDailyReq,
									onChange: (e) => setEditDailyReq(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日 Token 上限 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: editDailyTok,
									onChange: (e) => setEditDailyTok(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每月 Token 上限 (0=不限)" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: editMonthlyTok,
									onChange: (e) => setEditMonthlyTok(e.target.value)
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: { marginBottom: 12 },
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: styles_module_css_default.checkItem,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: editAllowShell,
								onChange: (e) => setEditAllowShell(e.target.checked)
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "允许本地 Shell / Terminal 工具" })]
						})
					}),
					overview.models.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: { marginBottom: 12 },
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "可用模型白名单" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: styles_module_css_default.subtitle,
								children: "（不勾选任何项表示允许全部已配置模型）"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.checkGrid,
								children: overview.models.map((m) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: styles_module_css_default.checkItem,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: editModels.includes(m.id),
										onChange: () => toggleInList(editModels, m.id, setEditModels)
									}), m.label]
								}, m.id))
							})
						]
					}),
					overview.tools.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: { marginBottom: 12 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "禁用特定工具（勾选即对该用户隐藏并拦截）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.checkGrid,
							children: overview.tools.map((t) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: styles_module_css_default.checkItem,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: editDeniedTools.includes(t.name),
										onChange: () => toggleInList(editDeniedTools, t.name, setEditDeniedTools)
									}),
									t.name,
									t.highRisk ? " (高危)" : ""
								]
							}, t.name))
						})]
					}),
					overview.plugins.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: { marginBottom: 12 },
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "允许使用的扩展插件" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.checkGrid,
							children: overview.plugins.map((p) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: styles_module_css_default.checkItem,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: editPlugins.includes(p.id),
									onChange: () => toggleInList(editPlugins, p.id, setEditPlugins)
								}), p.name]
							}, p.id))
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.btnRow,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
							onClick: () => void handleSaveEdit(editingUser.id),
							disabled: submitting,
							children: submitting ? "保存中…" : "保存更改"
						})
					})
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
	if (!status || !status.enabled || status.needsBootstrap || status.authenticated) return null;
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
	if (status.needsBootstrap) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.card,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.headerRow,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "多租户权限管控（待初始化）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "尚未创建管理员账号（当前不拦截现有连接）。请前往左侧“设置 → 多租户与权限”完成管理员初始化。"
			})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeMuted}`,
				children: "待初始化"
			})]
		})
	});
	if (status.user?.role !== "admin") return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.card,
		children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.headerRow,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "多租户权限管控（已启用）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
				className: styles_module_css_default.subtitle,
				children: [
					"当前管理员：",
					status.user.displayName,
					" (",
					status.user.username,
					")。请在左侧“设置 → 多租户与权限”中管理子用户、插件工具权限与 API 配额。"
				]
			})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: styles_module_css_default.badge,
				children: "已激活"
			})]
		})
	});
}

//#endregion
//#region src/client/TenantWorkbench.tsx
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
function TenantWorkbench() {
	const [activeTab, setActiveTab] = (0, react.useState)("users");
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
	const [showCreateModal, setShowCreateModal] = (0, react.useState)(false);
	const [newUsername, setNewUsername] = (0, react.useState)("");
	const [newDisplayName, setNewDisplayName] = (0, react.useState)("");
	const [newPassword, setNewPassword] = (0, react.useState)("");
	const [newRole, setNewRole] = (0, react.useState)("user");
	const [newAllowShell, setNewAllowShell] = (0, react.useState)(false);
	const [newDailyReq, setNewDailyReq] = (0, react.useState)("0");
	const [newDailyTok, setNewDailyTok] = (0, react.useState)("0");
	const [newMonthlyTok, setNewMonthlyTok] = (0, react.useState)("0");
	const [resetPwdUser, setResetPwdUser] = (0, react.useState)(null);
	const [resetPwdValue, setResetPwdValue] = (0, react.useState)("");
	const [selectedUserId, setSelectedUserId] = (0, react.useState)(null);
	const [pickerSearch, setPickerSearch] = (0, react.useState)("");
	const [draftRole, setDraftRole] = (0, react.useState)("user");
	const [draftAllowShell, setDraftAllowShell] = (0, react.useState)(false);
	const [draftDeniedTools, setDraftDeniedTools] = (0, react.useState)([]);
	const [draftAllowedToolsText, setDraftAllowedToolsText] = (0, react.useState)("");
	const [draftModels, setDraftModels] = (0, react.useState)([]);
	const [draftDailyReq, setDraftDailyReq] = (0, react.useState)("0");
	const [draftDailyTok, setDraftDailyTok] = (0, react.useState)("0");
	const [draftMonthlyTok, setDraftMonthlyTok] = (0, react.useState)("0");
	const [draftPlugins, setDraftPlugins] = (0, react.useState)([]);
	const [draftCustomPluginsText, setDraftCustomPluginsText] = (0, react.useState)("");
	const syncDraftFromUser = (0, react.useCallback)((u, installedPluginIds$1) => {
		if (!u) return;
		setDraftRole(u.role);
		setDraftAllowShell(u.allowShell);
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
	const installedPluginIds = (0, react.useMemo)(() => new Set((overview?.plugins ?? []).map((p) => p.id)), [overview?.plugins]);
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
	const filteredUsers = (0, react.useMemo)(() => {
		const q = searchQuery.trim().toLowerCase();
		return (overview?.users ?? []).filter((u) => {
			if (roleFilter !== "all" && u.role !== roleFilter) return false;
			if (statusFilter === "active" && u.disabled) return false;
			if (statusFilter === "disabled" && !u.disabled) return false;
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
		const map = /* @__PURE__ */ new Map();
		for (const tool of overview?.tools ?? []) {
			const key = tool.category || "其他工具";
			const arr = map.get(key) ?? [];
			arr.push(tool);
			map.set(key, arr);
		}
		return [...map.entries()];
	}, [overview?.tools]);
	const stats = (0, react.useMemo)(() => {
		const users = overview?.users ?? [];
		const activeCount = users.filter((u) => !u.disabled).length;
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
				deniedTools: [],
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
			setNewDailyReq("0");
			setNewDailyTok("0");
			setNewMonthlyTok("0");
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
				deniedTools: draftDeniedTools,
				allowedTools: parseListInput(draftAllowedToolsText)
			});
			setNotice(`已保存 ${selectedUser.displayName} 的角色与工具权限`);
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
	const handleSavePlugins = async () => {
		if (!selectedUser) return;
		setSubmitting(true);
		setError(null);
		setNotice(null);
		try {
			const merged = Array.from(new Set([...draftPlugins, ...parseListInput(draftCustomPluginsText)]));
			await updateTenantUser(selectedUser.id, { allowedPlugins: merged });
			setNotice(`已保存 ${selectedUser.displayName} 的插件开放范围`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "保存插件权限失败");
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
				style: { maxWidth: 560 },
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: styles_module_css_default.title,
						children: "初始化系统管理员"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: styles_module_css_default.subtitle,
						children: "初始化完成前不会拦截现有连接；创建管理员后，即可在本控制台集中管理用户、权限、API 额度与插件开放范围。"
					}),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.bannerError,
						style: { marginTop: 12 },
						children: error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: styles_module_css_default.card,
						style: { marginTop: 12 },
						onSubmit: (e) => void handleBootstrap(e),
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.grid,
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
				style: { maxWidth: 420 },
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
						className: styles_module_css_default.title,
						children: "登录多租户控制台"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: styles_module_css_default.subtitle,
						children: "请使用管理员账号登录以管理用户、工具权限、API 额度与插件范围。"
					}),
					error && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.bannerError,
						style: { marginTop: 12 },
						children: error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
						className: styles_module_css_default.card,
						style: { marginTop: 12 },
						onSubmit: (e) => void handleLogin(e),
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								style: { marginBottom: 10 },
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "用户名" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									value: initUsername,
									onChange: (e) => setInitUsername(e.target.value),
									required: true
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								style: { marginBottom: 14 },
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
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.workbench,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.wbHeader,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.wbBrand,
					children: "我的账号与配额"
				})
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.wbBody,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.wbStats,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbStatCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatLabel,
									children: "当前账号"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatValue,
									children: me?.displayName
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: styles_module_css_default.wbStatSub,
									children: [me?.username, " · 普通子用户"]
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbStatCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatLabel,
									children: "本地 Shell 权限"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatValue,
									children: me?.allowShell ? "已开放" : "已禁用"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatSub,
									children: "由管理员统一管控"
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbStatCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatLabel,
									children: "可用模型范围"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatValue,
									children: !me || me.allowedModels.length === 0 ? "全部模型" : `${me.allowedModels.length} 个模型`
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatSub,
									children: "API 凭证由管理员统一托管"
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbStatCard,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatLabel,
									children: "配额上限"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: styles_module_css_default.wbStatValue,
									children: me?.quota.dailyRequests ? `${me.quota.dailyRequests} 次/日` : "不限次数"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									className: styles_module_css_default.wbStatSub,
									children: [
										"日 Token: ",
										me?.quota.dailyTokens ? formatNumber(me.quota.dailyTokens) : "不限",
										" · 月 Token:",
										" ",
										me?.quota.monthlyTokens ? formatNumber(me.quota.monthlyTokens) : "不限"
									]
								})
							]
						})
					]
				}), me?.workspaceDir && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.card,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "专属隔离工作区" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: styles_module_css_default.mono,
						style: { margin: "6px 0 0" },
						children: me.workspaceDir
					})]
				})]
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
					"选择成员（",
					pickerUsers.length,
					"）"
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				className: styles_module_css_default.input,
				style: {
					height: 28,
					fontSize: 12
				},
				placeholder: "搜索用户名或姓名…",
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
					gap: 8,
					minWidth: 0
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: styles_module_css_default.wbAvatar,
					children: (u.displayName || u.username).slice(0, 1).toUpperCase()
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: { minWidth: 0 },
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							fontWeight: 600,
							fontSize: 12,
							overflow: "hidden",
							textOverflow: "ellipsis",
							whiteSpace: "nowrap"
						},
						children: u.displayName
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.subtitle,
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
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.wbTabs,
						role: "tablist",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								"aria-selected": activeTab === "users",
								className: `${styles_module_css_default.wbTab} ${activeTab === "users" ? styles_module_css_default.wbTabActive : ""}`,
								onClick: () => setActiveTab("users"),
								children: "用户管理"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								"aria-selected": activeTab === "permissions",
								className: `${styles_module_css_default.wbTab} ${activeTab === "permissions" ? styles_module_css_default.wbTabActive : ""}`,
								onClick: () => setActiveTab("permissions"),
								children: "权限与工具"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								"aria-selected": activeTab === "quotas",
								className: `${styles_module_css_default.wbTab} ${activeTab === "quotas" ? styles_module_css_default.wbTabActive : ""}`,
								onClick: () => setActiveTab("quotas"),
								children: "API 与额度"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								"aria-selected": activeTab === "plugins",
								className: `${styles_module_css_default.wbTab} ${activeTab === "plugins" ? styles_module_css_default.wbTabActive : ""}`,
								onClick: () => setActiveTab("plugins"),
								children: "插件开放范围"
							})
						]
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.btnRow,
					children: [
						overview && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: `${styles_module_css_default.btn} ${overview.config.enabled ? "" : styles_module_css_default.btnDanger}`,
							onClick: () => void handleToggleGlobalEnabled(),
							disabled: submitting,
							title: "点击切换多租户全局拦截状态",
							children: overview.config.enabled ? "● 管控已启用" : "○ 管控已停用"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: `${styles_module_css_default.btn} ${styles_module_css_default.btnSuccess}`,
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
											"启用 ",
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
											" 模型 / ",
											stats.pluginCount,
											" 插件"
										]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.wbStatSub,
										children: "按用户独立配置白名单"
									})
								]
							})
						]
					}),
					activeTab === "users" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.card,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.wbToolbar,
							style: { marginBottom: 12 },
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.btnRow,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", { children: [
										"成员列表（",
										filteredUsers.length,
										"）"
									] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("select", {
										className: styles_module_css_default.select,
										style: {
											height: 28,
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
											height: 28,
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
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "会话数" }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "Shell / 模型 / 插件" }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "今日 / 本月用量" }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: "操作" })
								] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tbody", { children: [filteredUsers.map((u) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: {
											display: "flex",
											alignItems: "center",
											gap: 8
										},
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: styles_module_css_default.wbAvatar,
											children: (u.displayName || u.username).slice(0, 1).toUpperCase()
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: u.displayName }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: styles_module_css_default.subtitle,
											children: u.username
										})] })]
									}) }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: `${styles_module_css_default.badge} ${u.role === "admin" ? "" : styles_module_css_default.badgeMuted}`,
											children: u.role === "admin" ? "管理员" : "子用户"
										}),
										" ",
										u.disabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeDanger}`,
											children: "已禁用"
										})
									] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: styles_module_css_default.mono,
										style: { maxWidth: 200 },
										children: u.workspaceDir || "默认隔离目录"
									}) }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: u.sessionCount ?? 0 }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: { fontSize: 11 },
										children: [
											"Shell：",
											u.allowShell ? "允许" : "禁用",
											" · 模型：",
											u.allowedModels.length === 0 ? "全部" : `${u.allowedModels.length}个`,
											" · 插件：",
											u.allowedPlugins.length === 0 ? "默认" : `${u.allowedPlugins.length}个`
										]
									}) }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("td", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: u.usage ? `${u.usage.daily.requests} 次 / ${formatNumber(u.usage.daily.totalTokens)}` : "-" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.subtitle,
										children: ["月 ", formatNumber(u.usage?.monthlyTokens ?? 0)]
									})] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.btnRow,
										children: [
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: styles_module_css_default.btn,
												onClick: () => jumpToUserTab(u, "permissions"),
												children: "权限"
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: styles_module_css_default.btn,
												onClick: () => jumpToUserTab(u, "quotas"),
												children: "额度"
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: styles_module_css_default.btn,
												onClick: () => jumpToUserTab(u, "plugins"),
												children: "插件"
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: styles_module_css_default.btn,
												onClick: () => {
													setResetPwdUser(u);
													setResetPwdValue("");
												},
												children: "改密"
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: styles_module_css_default.btn,
												onClick: () => void handleRevoke(u),
												children: "踢下线"
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: styles_module_css_default.btn,
												onClick: () => void handleToggleDisable(u),
												children: u.disabled ? "启用" : "禁用"
											}),
											/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: `${styles_module_css_default.btn} ${styles_module_css_default.btnDanger}`,
												onClick: () => void handleDelete(u),
												children: "删除"
											})
										]
									}) })
								] }, u.id)), filteredUsers.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tr", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
									colSpan: 7,
									style: {
										textAlign: "center",
										padding: 24,
										opacity: .65
									},
									children: "没有匹配的成员账号"
								}) })] })]
							})
						})]
					}),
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
										children: "控制成员角色、本地终端/Shell 高危权限，以及具体工具的黑名单/白名单。"
									})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
										onClick: () => void handleSavePermissions(),
										disabled: submitting,
										children: submitting ? "保存中…" : "保存权限配置"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.grid,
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
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "本地 Shell / Terminal 权限" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
											className: styles_module_css_default.checkItem,
											style: { height: 32 },
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												type: "checkbox",
												checked: draftAllowShell,
												onChange: (e) => setDraftAllowShell(e.target.checked)
											}), "允许使用 bash / pwsh / terminal 等高危终端工具"]
										})]
									})]
								}),
								draftRole === "admin" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.bannerOk,
									children: "提示：管理员默认拥有全部工具权限（显式黑名单除外）。"
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
										className: styles_module_css_default.wbSectionTitle,
										children: "禁用工具黑名单（勾选即对该用户隐藏并强制拦截）"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.btnRow,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: styles_module_css_default.btn,
											onClick: () => setDraftDeniedTools((overview?.tools ?? []).filter((t) => t.highRisk).map((t) => t.name)),
											children: "一键禁用高危工具"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: styles_module_css_default.btn,
											onClick: () => setDraftDeniedTools([]),
											children: "清空黑名单"
										})]
									})]
								}), groupedTools.length > 0 ? groupedTools.map(([category, list]) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: { marginTop: 10 },
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: styles_module_css_default.subtitle,
										style: { fontWeight: 600 },
										children: category
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: styles_module_css_default.checkGrid,
										children: list.map((t) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
											className: styles_module_css_default.checkItem,
											title: t.description,
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													type: "checkbox",
													checked: draftDeniedTools.includes(t.name),
													onChange: () => toggleItem(draftDeniedTools, t.name, setDraftDeniedTools)
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t.name }),
												t.highRisk && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeDanger}`,
													children: "高危"
												})
											]
										}, t.name))
									})]
								}, category)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
									className: styles_module_css_default.subtitle,
									children: "当前未检测到已注册工具目录。"
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "工具白名单（可选，每行一个工具名或前缀通配如 `weknora_*`；留空表示允许除黑名单外的所有工具）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										className: styles_module_css_default.input,
										style: {
											height: 76,
											padding: 8,
											fontFamily: "inherit",
											resize: "vertical"
										},
										value: draftAllowedToolsText,
										onChange: (e) => setDraftAllowedToolsText(e.target.value),
										placeholder: "例如：\nread_file\nweknora_*"
									})]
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
									className: styles_module_css_default.wbStats,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.wbStatCard,
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: styles_module_css_default.wbStatLabel,
													children: "今日请求次数"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
													className: styles_module_css_default.wbStatValue,
													children: [selectedUser.usage?.daily.requests ?? 0, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														style: {
															fontSize: 12,
															fontWeight: 400,
															opacity: .7
														},
														children: [
															" ",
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
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
													className: styles_module_css_default.wbStatValue,
													children: [formatNumber(selectedUser.usage?.daily.totalTokens ?? 0), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														style: {
															fontSize: 12,
															fontWeight: 400,
															opacity: .7
														},
														children: [
															" ",
															" / ",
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
												})
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.wbStatCard,
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: styles_module_css_default.wbStatLabel,
													children: "本月 Token 消耗"
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
													className: styles_module_css_default.wbStatValue,
													children: [formatNumber(selectedUser.usage?.monthlyTokens ?? 0), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
														style: {
															fontSize: 12,
															fontWeight: 400,
															opacity: .7
														},
														children: [
															" ",
															" / ",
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
												})
											]
										})
									]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.grid,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: styles_module_css_default.field,
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "每日请求上限（0 = 不限）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
												className: styles_module_css_default.input,
												type: "number",
												min: 0,
												value: draftDailyReq,
												onChange: (e) => setDraftDailyReq(e.target.value)
											})]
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
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									style: { marginBottom: 8 },
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", {
										className: styles_module_css_default.wbSectionTitle,
										children: "可用模型白名单"
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: styles_module_css_default.subtitle,
										children: "不勾选任何模型时，表示允许使用管理员已配置的全部模型。"
									})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: styles_module_css_default.btnRow,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: styles_module_css_default.btn,
											onClick: () => setDraftModels((overview?.models ?? []).map((m) => m.id)),
											children: "全选"
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: styles_module_css_default.btn,
											onClick: () => setDraftModels([]),
											children: "不限（清空）"
										})]
									})]
								}), (overview?.models ?? []).length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: styles_module_css_default.wbPluginGrid,
									children: (overview?.models ?? []).map((m) => {
										const checked = draftModels.includes(m.id);
										return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
											className: `${styles_module_css_default.wbPluginCard} ${checked ? styles_module_css_default.wbPluginCardActive : ""}`,
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
												style: { minWidth: 0 },
												children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													style: {
														fontWeight: 600,
														fontSize: 12
													},
													children: m.label
												}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
													className: styles_module_css_default.mono,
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
									children: "暂未检测到可用模型，请先在「设置 → 模型 / AI 提供方」配置 API Key。"
								})] })
							]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.wbDetailCard,
							children: "请先在左侧选择一名成员"
						})]
					}),
					activeTab === "plugins" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.wbSplit,
						children: [renderUserPicker((u) => u.allowedPlugins.length === 0 ? "未额外开放" : `${u.allowedPlugins.length} 项`), selectedUser ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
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
											") · 插件开放范围"
										]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
										className: styles_module_css_default.subtitle,
										children: "选择向该成员开放的已安装扩展插件与 Remote 动作命名空间（如 WeKnora 知识库等）。"
									})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
										type: "button",
										className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
										onClick: () => void handleSavePlugins(),
										disabled: submitting,
										children: submitting ? "保存中…" : "保存插件开放范围"
									})]
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.headerRow,
									style: { marginBottom: 8 },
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
												style: { minWidth: 0 },
												children: [
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														style: {
															fontWeight: 600,
															fontSize: 12
														},
														children: p.name
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														className: styles_module_css_default.mono,
														children: p.id
													}),
													/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
														style: { marginTop: 4 },
														children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
															className: `${styles_module_css_default.badge} ${p.enabled ? "" : styles_module_css_default.badgeMuted}`,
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
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: styles_module_css_default.field,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("label", { children: "自定义开放的插件 Remote 动作（每行一条，格式 `namespace/method`，例如 `weknora/query`）" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
										className: styles_module_css_default.input,
										style: {
											height: 76,
											padding: 8,
											fontFamily: "inherit",
											resize: "vertical"
										},
										value: draftCustomPluginsText,
										onChange: (e) => setDraftCustomPluginsText(e.target.value),
										placeholder: "每行输入一条自定义插件 ID 或 Remote 动作名…"
									})]
								})
							]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.wbDetailCard,
							children: "请先在左侧选择一名成员"
						})]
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
								className: styles_module_css_default.btn,
								onClick: () => setShowCreateModal(false),
								children: "关闭"
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: styles_module_css_default.subtitle,
							children: "普通子用户默认禁用本地 Shell 工具，并自动创建独立隔离工作区目录。"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.grid,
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
								className: styles_module_css_default.btn,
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
//#region src/client/UserBadge.tsx
function UserBadge() {
	const [user, setUser] = (0, react.useState)(() => readInjectedUser());
	const [showPwdModal, setShowPwdModal] = (0, react.useState)(false);
	const [currentPassword, setCurrentPassword] = (0, react.useState)("");
	const [newPassword, setNewPassword] = (0, react.useState)("");
	const [confirmPassword, setConfirmPassword] = (0, react.useState)("");
	const [pwdError, setPwdError] = (0, react.useState)(null);
	const [pwdNotice, setPwdNotice] = (0, react.useState)(null);
	const [changing, setChanging] = (0, react.useState)(false);
	const refreshUser = (0, react.useCallback)(() => {
		fetchCurrentUser().then((loaded) => {
			setUser(loaded);
		});
	}, []);
	(0, react.useEffect)(() => {
		refreshUser();
		window.addEventListener(AUTH_CHANGED_EVENT, refreshUser);
		return () => {
			window.removeEventListener(AUTH_CHANGED_EVENT, refreshUser);
		};
	}, [refreshUser]);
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
		className: styles_module_css_default.footerWidget,
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
				className: styles_module_css_default.userChip,
				title: `${user.displayName} (${user.username})`,
				children: user.displayName
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: styles_module_css_default.btn,
				onClick: openPwdModal,
				disabled: changing,
				title: "修改登录密码",
				children: "改密"
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				className: `${styles_module_css_default.btn} ${styles_module_css_default.btnDanger}`,
				onClick: () => void logoutCurrentUser(),
				title: "退出当前账号",
				children: "退出"
			})
		]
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
						children: "修改密码"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: styles_module_css_default.btn,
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
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.btnRow,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "submit",
						className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
						disabled: changing,
						children: changing ? "保存中…" : "确认修改"
					})
				})
			]
		})
	})] });
}

//#endregion
//#region src/client/index.ts
const name = "dsh-multi-tenancy";
const inject = ["slots"];
const WORKBENCH_PANEL_ID = "multi-tenancy-console";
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
		slots.inject("main", () => slots.register({
			name: "main",
			key: WORKBENCH_PANEL_ID
		}, TenantWorkbench));
		slots.inject("sidebar.panellist", () => slots.register({
			name: "sidebar.panellist",
			id: WORKBENCH_PANEL_ID,
			order: 29,
			label: () => "多租户控制台"
		}, MultiTenancySectionIcon));
		slots.inject("sidebar.footer.action", () => slots.register({
			name: "sidebar.footer.action",
			id: "multi-tenancy-user-badge",
			order: 100
		}, UserBadge));
		slots.inject("shell.overlay", () => slots.register({
			name: "shell.overlay",
			id: "multi-tenancy-login-overlay",
			order: 100
		}, LoginOverlay));
		slots.inject("settings.section", () => slots.register({
			name: "settings.section",
			id: "multi-tenancy-admin",
			order: 45,
			label: () => "多租户与权限"
		}, AdminPanel));
		slots.inject("settings.section.icon", () => slots.register({
			name: "settings.section.icon",
			id: "multi-tenancy-admin",
			order: 45
		}, MultiTenancySectionIcon));
		slots.inject("settings.general.item", () => slots.register({
			name: "settings.general.item",
			id: "multi-tenancy-setup-card",
			order: 90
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