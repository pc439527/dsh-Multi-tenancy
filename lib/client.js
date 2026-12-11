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
const css = ".uQz59G_panel{flex-direction:column;gap:16px;padding:4px 0 24px;font-size:13px;line-height:1.5;display:flex}.uQz59G_headerRow{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;display:flex}.uQz59G_title{margin:0;font-size:16px;font-weight:600}.uQz59G_subtitle{opacity:.72;margin:2px 0 0;font-size:12px}.uQz59G_card{background:#8080800a;border:1px solid #80808040;border-radius:10px;padding:14px 16px}.uQz59G_grid{grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;display:grid}.uQz59G_field{flex-direction:column;gap:4px;display:flex}.uQz59G_field label{opacity:.85;font-size:12px;font-weight:500}.uQz59G_input,.uQz59G_select{height:32px;color:inherit;background:0 0;border:1px solid #80808059;border-radius:6px;padding:0 10px;font-size:13px}.uQz59G_btnRow{flex-wrap:wrap;align-items:center;gap:8px;display:flex}.uQz59G_btn{height:30px;color:inherit;cursor:pointer;background:0 0;border:1px solid #80808059;border-radius:6px;padding:0 12px;font-size:12px;font-weight:500}.uQz59G_btnPrimary{color:#fff;background:#2563eb;border-color:#2563eb}.uQz59G_btnDanger{color:#dc2626;border-color:#dc262673}.uQz59G_tableWrap{overflow-x:auto}.uQz59G_table{border-collapse:collapse;width:100%;font-size:12px}.uQz59G_table th,.uQz59G_table td{text-align:left;vertical-align:middle;border-bottom:1px solid #8080802e;padding:8px 10px}.uQz59G_badge{color:#2563eb;background:#2563eb24;border-radius:999px;align-items:center;padding:2px 7px;font-size:11px;font-weight:500;display:inline-flex}.uQz59G_badgeMuted{color:inherit;opacity:.78;background:#80808029}.uQz59G_badgeDanger{color:#dc2626;background:#dc262624}.uQz59G_checkGrid{flex-wrap:wrap;gap:8px 14px;margin-top:6px;display:flex}.uQz59G_checkItem{cursor:pointer;align-items:center;gap:5px;font-size:12px;display:inline-flex}.uQz59G_bannerError{color:#dc2626;background:#dc26261f;border-radius:8px;padding:8px 12px;font-size:12px}.uQz59G_bannerOk{color:#16a34a;background:#16a34a1f;border-radius:8px;padding:8px 12px;font-size:12px}.uQz59G_footerWidget{align-items:center;gap:6px;font-size:12px;display:flex}.uQz59G_userChip{text-overflow:ellipsis;white-space:nowrap;background:#8080801f;border-radius:6px;max-width:120px;padding:3px 8px;font-weight:500;overflow:hidden}.uQz59G_overlayBackdrop{z-index:9999;backdrop-filter:blur(6px);pointer-events:auto;background:#0f172ab8;justify-content:center;align-items:center;padding:20px;display:flex;position:fixed;inset:0}.uQz59G_overlayCard{background:var(--dsh-surface,#111827);width:100%;max-width:390px;color:var(--dsh-text,#f8fafc);border:1px solid #94a3b840;border-radius:14px;flex-direction:column;gap:14px;padding:24px;display:flex;box-shadow:0 24px 48px #00000073}";
const tagId = "dsh-multi-tenancy/styles.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "dsh-multi-tenancy";
	tag.dataset.pluginCss = tagId;
	tag.textContent = css;
	document.head.appendChild(tag);
}
var styles_module_css_default = {
	"btnRow": "uQz59G_btnRow",
	"badge": "uQz59G_badge",
	"userChip": "uQz59G_userChip",
	"subtitle": "uQz59G_subtitle",
	"overlayCard": "uQz59G_overlayCard",
	"select": "uQz59G_select",
	"btnDanger": "uQz59G_btnDanger",
	"checkItem": "uQz59G_checkItem",
	"field": "uQz59G_field",
	"input": "uQz59G_input",
	"overlayBackdrop": "uQz59G_overlayBackdrop",
	"panel": "uQz59G_panel",
	"title": "uQz59G_title",
	"btn": "uQz59G_btn",
	"btnPrimary": "uQz59G_btnPrimary",
	"table": "uQz59G_table",
	"badgeMuted": "uQz59G_badgeMuted",
	"badgeDanger": "uQz59G_badgeDanger",
	"headerRow": "uQz59G_headerRow",
	"card": "uQz59G_card",
	"grid": "uQz59G_grid",
	"tableWrap": "uQz59G_tableWrap",
	"checkGrid": "uQz59G_checkGrid",
	"bannerError": "uQz59G_bannerError",
	"bannerOk": "uQz59G_bannerOk",
	"footerWidget": "uQz59G_footerWidget"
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