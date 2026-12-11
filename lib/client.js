window.__ModuleLoader__.load({ id: "dsh-multi-tenancy", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
//#region rolldown:runtime
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function() {
	return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n$2 = keys.length, key; i < n$2; i++) {
		key = keys[i];
		if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
			get: ((k$1) => from[k$1]).bind(null, key),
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

//#region node_modules/.pnpm/react@18.3.1/node_modules/react/cjs/react.production.min.js
var require_react_production_min = /* @__PURE__ */ __commonJS({ "node_modules/.pnpm/react@18.3.1/node_modules/react/cjs/react.production.min.js": ((exports) => {
	var l$1 = Symbol.for("react.element"), n$1 = Symbol.for("react.portal"), p$1 = Symbol.for("react.fragment"), q$1 = Symbol.for("react.strict_mode"), r = Symbol.for("react.profiler"), t = Symbol.for("react.provider"), u = Symbol.for("react.context"), v = Symbol.for("react.forward_ref"), w = Symbol.for("react.suspense"), x = Symbol.for("react.memo"), y = Symbol.for("react.lazy"), z = Symbol.iterator;
	function A(a) {
		if (null === a || "object" !== typeof a) return null;
		a = z && a[z] || a["@@iterator"];
		return "function" === typeof a ? a : null;
	}
	var B = {
		isMounted: function() {
			return !1;
		},
		enqueueForceUpdate: function() {},
		enqueueReplaceState: function() {},
		enqueueSetState: function() {}
	}, C = Object.assign, D = {};
	function E(a, b, e) {
		this.props = a;
		this.context = b;
		this.refs = D;
		this.updater = e || B;
	}
	E.prototype.isReactComponent = {};
	E.prototype.setState = function(a, b) {
		if ("object" !== typeof a && "function" !== typeof a && null != a) throw Error("setState(...): takes an object of state variables to update or a function which returns an object of state variables.");
		this.updater.enqueueSetState(this, a, b, "setState");
	};
	E.prototype.forceUpdate = function(a) {
		this.updater.enqueueForceUpdate(this, a, "forceUpdate");
	};
	function F() {}
	F.prototype = E.prototype;
	function G(a, b, e) {
		this.props = a;
		this.context = b;
		this.refs = D;
		this.updater = e || B;
	}
	var H = G.prototype = new F();
	H.constructor = G;
	C(H, E.prototype);
	H.isPureReactComponent = !0;
	var I = Array.isArray, J = Object.prototype.hasOwnProperty, K = { current: null }, L = {
		key: !0,
		ref: !0,
		__self: !0,
		__source: !0
	};
	function M(a, b, e) {
		var d, c = {}, k$1 = null, h = null;
		if (null != b) for (d in void 0 !== b.ref && (h = b.ref), void 0 !== b.key && (k$1 = "" + b.key), b) J.call(b, d) && !L.hasOwnProperty(d) && (c[d] = b[d]);
		var g = arguments.length - 2;
		if (1 === g) c.children = e;
		else if (1 < g) {
			for (var f$1 = Array(g), m$1 = 0; m$1 < g; m$1++) f$1[m$1] = arguments[m$1 + 2];
			c.children = f$1;
		}
		if (a && a.defaultProps) for (d in g = a.defaultProps, g) void 0 === c[d] && (c[d] = g[d]);
		return {
			$$typeof: l$1,
			type: a,
			key: k$1,
			ref: h,
			props: c,
			_owner: K.current
		};
	}
	function N(a, b) {
		return {
			$$typeof: l$1,
			type: a.type,
			key: b,
			ref: a.ref,
			props: a.props,
			_owner: a._owner
		};
	}
	function O(a) {
		return "object" === typeof a && null !== a && a.$$typeof === l$1;
	}
	function escape(a) {
		var b = {
			"=": "=0",
			":": "=2"
		};
		return "$" + a.replace(/[=:]/g, function(a$1) {
			return b[a$1];
		});
	}
	var P = /\/+/g;
	function Q(a, b) {
		return "object" === typeof a && null !== a && null != a.key ? escape("" + a.key) : b.toString(36);
	}
	function R(a, b, e, d, c) {
		var k$1 = typeof a;
		if ("undefined" === k$1 || "boolean" === k$1) a = null;
		var h = !1;
		if (null === a) h = !0;
		else switch (k$1) {
			case "string":
			case "number":
				h = !0;
				break;
			case "object": switch (a.$$typeof) {
				case l$1:
				case n$1: h = !0;
			}
		}
		if (h) return h = a, c = c(h), a = "" === d ? "." + Q(h, 0) : d, I(c) ? (e = "", null != a && (e = a.replace(P, "$&/") + "/"), R(c, b, e, "", function(a$1) {
			return a$1;
		})) : null != c && (O(c) && (c = N(c, e + (!c.key || h && h.key === c.key ? "" : ("" + c.key).replace(P, "$&/") + "/") + a)), b.push(c)), 1;
		h = 0;
		d = "" === d ? "." : d + ":";
		if (I(a)) for (var g = 0; g < a.length; g++) {
			k$1 = a[g];
			var f$1 = d + Q(k$1, g);
			h += R(k$1, b, e, f$1, c);
		}
		else if (f$1 = A(a), "function" === typeof f$1) for (a = f$1.call(a), g = 0; !(k$1 = a.next()).done;) k$1 = k$1.value, f$1 = d + Q(k$1, g++), h += R(k$1, b, e, f$1, c);
		else if ("object" === k$1) throw b = String(a), Error("Objects are not valid as a React child (found: " + ("[object Object]" === b ? "object with keys {" + Object.keys(a).join(", ") + "}" : b) + "). If you meant to render a collection of children, use an array instead.");
		return h;
	}
	function S(a, b, e) {
		if (null == a) return a;
		var d = [], c = 0;
		R(a, d, "", "", function(a$1) {
			return b.call(e, a$1, c++);
		});
		return d;
	}
	function T(a) {
		if (-1 === a._status) {
			var b = a._result;
			b = b();
			b.then(function(b$1) {
				if (0 === a._status || -1 === a._status) a._status = 1, a._result = b$1;
			}, function(b$1) {
				if (0 === a._status || -1 === a._status) a._status = 2, a._result = b$1;
			});
			-1 === a._status && (a._status = 0, a._result = b);
		}
		if (1 === a._status) return a._result.default;
		throw a._result;
	}
	var U = { current: null }, V = { transition: null }, W = {
		ReactCurrentDispatcher: U,
		ReactCurrentBatchConfig: V,
		ReactCurrentOwner: K
	};
	function X() {
		throw Error("act(...) is not supported in production builds of React.");
	}
	exports.Children = {
		map: S,
		forEach: function(a, b, e) {
			S(a, function() {
				b.apply(this, arguments);
			}, e);
		},
		count: function(a) {
			var b = 0;
			S(a, function() {
				b++;
			});
			return b;
		},
		toArray: function(a) {
			return S(a, function(a$1) {
				return a$1;
			}) || [];
		},
		only: function(a) {
			if (!O(a)) throw Error("React.Children.only expected to receive a single React element child.");
			return a;
		}
	};
	exports.Component = E;
	exports.Fragment = p$1;
	exports.Profiler = r;
	exports.PureComponent = G;
	exports.StrictMode = q$1;
	exports.Suspense = w;
	exports.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED = W;
	exports.act = X;
	exports.cloneElement = function(a, b, e) {
		if (null === a || void 0 === a) throw Error("React.cloneElement(...): The argument must be a React element, but you passed " + a + ".");
		var d = C({}, a.props), c = a.key, k$1 = a.ref, h = a._owner;
		if (null != b) {
			void 0 !== b.ref && (k$1 = b.ref, h = K.current);
			void 0 !== b.key && (c = "" + b.key);
			if (a.type && a.type.defaultProps) var g = a.type.defaultProps;
			for (f$1 in b) J.call(b, f$1) && !L.hasOwnProperty(f$1) && (d[f$1] = void 0 === b[f$1] && void 0 !== g ? g[f$1] : b[f$1]);
		}
		var f$1 = arguments.length - 2;
		if (1 === f$1) d.children = e;
		else if (1 < f$1) {
			g = Array(f$1);
			for (var m$1 = 0; m$1 < f$1; m$1++) g[m$1] = arguments[m$1 + 2];
			d.children = g;
		}
		return {
			$$typeof: l$1,
			type: a.type,
			key: c,
			ref: k$1,
			props: d,
			_owner: h
		};
	};
	exports.createContext = function(a) {
		a = {
			$$typeof: u,
			_currentValue: a,
			_currentValue2: a,
			_threadCount: 0,
			Provider: null,
			Consumer: null,
			_defaultValue: null,
			_globalName: null
		};
		a.Provider = {
			$$typeof: t,
			_context: a
		};
		return a.Consumer = a;
	};
	exports.createElement = M;
	exports.createFactory = function(a) {
		var b = M.bind(null, a);
		b.type = a;
		return b;
	};
	exports.createRef = function() {
		return { current: null };
	};
	exports.forwardRef = function(a) {
		return {
			$$typeof: v,
			render: a
		};
	};
	exports.isValidElement = O;
	exports.lazy = function(a) {
		return {
			$$typeof: y,
			_payload: {
				_status: -1,
				_result: a
			},
			_init: T
		};
	};
	exports.memo = function(a, b) {
		return {
			$$typeof: x,
			type: a,
			compare: void 0 === b ? null : b
		};
	};
	exports.startTransition = function(a) {
		var b = V.transition;
		V.transition = {};
		try {
			a();
		} finally {
			V.transition = b;
		}
	};
	exports.unstable_act = X;
	exports.useCallback = function(a, b) {
		return U.current.useCallback(a, b);
	};
	exports.useContext = function(a) {
		return U.current.useContext(a);
	};
	exports.useDebugValue = function() {};
	exports.useDeferredValue = function(a) {
		return U.current.useDeferredValue(a);
	};
	exports.useEffect = function(a, b) {
		return U.current.useEffect(a, b);
	};
	exports.useId = function() {
		return U.current.useId();
	};
	exports.useImperativeHandle = function(a, b, e) {
		return U.current.useImperativeHandle(a, b, e);
	};
	exports.useInsertionEffect = function(a, b) {
		return U.current.useInsertionEffect(a, b);
	};
	exports.useLayoutEffect = function(a, b) {
		return U.current.useLayoutEffect(a, b);
	};
	exports.useMemo = function(a, b) {
		return U.current.useMemo(a, b);
	};
	exports.useReducer = function(a, b, e) {
		return U.current.useReducer(a, b, e);
	};
	exports.useRef = function(a) {
		return U.current.useRef(a);
	};
	exports.useState = function(a) {
		return U.current.useState(a);
	};
	exports.useSyncExternalStore = function(a, b, e) {
		return U.current.useSyncExternalStore(a, b, e);
	};
	exports.useTransition = function() {
		return U.current.useTransition();
	};
	exports.version = "18.3.1";
}) });

//#endregion
//#region node_modules/.pnpm/react@18.3.1/node_modules/react/index.js
var require_react = /* @__PURE__ */ __commonJS({ "node_modules/.pnpm/react@18.3.1/node_modules/react/index.js": ((exports, module) => {
	module.exports = require_react_production_min();
}) });

//#endregion
//#region src/client/api.ts
var import_react = /* @__PURE__ */ __toESM(require_react());
const AUTH_BASE = "/plugins/dsh-multi-tenancy/auth";
const API_BASE = "/plugins/dsh-multi-tenancy/api";
function readInjectedUser() {
	const raw = globalThis.__DSH_TENANT_USER__;
	if (raw && typeof raw === "object" && "id" in raw && "username" in raw) return raw;
	return null;
}
async function jsonRequest(url, init) {
	const res = await fetch(url, {
		credentials: "same-origin",
		headers: {
			"content-type": "application/json",
			...init?.headers ?? {}
		},
		...init
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok || data.ok === false) throw new Error(data.error ?? `请求失败 (${res.status})`);
	return data;
}
async function fetchAuthStatus() {
	return jsonRequest(`${AUTH_BASE}/status`, { method: "GET" });
}
async function bootstrapAdmin(input) {
	return (await jsonRequest(`${AUTH_BASE}/bootstrap`, {
		method: "POST",
		body: JSON.stringify(input)
	})).user;
}
async function loginWithPassword(username, password) {
	return (await jsonRequest(`${AUTH_BASE}/login`, {
		method: "POST",
		body: JSON.stringify({
			username,
			password
		})
	})).user;
}
async function fetchCurrentUser() {
	try {
		return (await jsonRequest(`${AUTH_BASE}/me`, { method: "GET" })).user;
	} catch {
		return readInjectedUser();
	}
}
async function logoutCurrentUser() {
	await fetch(`${AUTH_BASE}/logout`, {
		method: "POST",
		credentials: "same-origin"
	});
	window.location.replace("/login");
}
async function changeMyPassword(currentPassword, newPassword) {
	await jsonRequest(`${AUTH_BASE}/change-password`, {
		method: "POST",
		body: JSON.stringify({
			currentPassword,
			newPassword
		})
	});
}
async function fetchAdminOverview() {
	return jsonRequest(`${API_BASE}/overview`, { method: "GET" });
}
async function createTenantUser(input) {
	return (await jsonRequest(`${API_BASE}/users`, {
		method: "POST",
		body: JSON.stringify(input)
	})).user;
}
async function updateTenantUser(userId, patch) {
	return (await jsonRequest(`${API_BASE}/users/${encodeURIComponent(userId)}`, {
		method: "PATCH",
		body: JSON.stringify(patch)
	})).user;
}
async function revokeTenantUser(userId) {
	await jsonRequest(`${API_BASE}/users/${encodeURIComponent(userId)}/revoke`, { method: "POST" });
}
async function deleteTenantUser(userId) {
	await jsonRequest(`${API_BASE}/users/${encodeURIComponent(userId)}`, { method: "DELETE" });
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
	"table": "uQz59G_table",
	"btn": "uQz59G_btn",
	"panel": "uQz59G_panel",
	"subtitle": "uQz59G_subtitle",
	"card": "uQz59G_card",
	"badgeMuted": "uQz59G_badgeMuted",
	"overlayCard": "uQz59G_overlayCard",
	"input": "uQz59G_input",
	"btnPrimary": "uQz59G_btnPrimary",
	"bannerOk": "uQz59G_bannerOk",
	"grid": "uQz59G_grid",
	"userChip": "uQz59G_userChip",
	"checkGrid": "uQz59G_checkGrid",
	"bannerError": "uQz59G_bannerError",
	"btnDanger": "uQz59G_btnDanger",
	"footerWidget": "uQz59G_footerWidget",
	"headerRow": "uQz59G_headerRow",
	"badgeDanger": "uQz59G_badgeDanger",
	"field": "uQz59G_field",
	"tableWrap": "uQz59G_tableWrap",
	"checkItem": "uQz59G_checkItem",
	"overlayBackdrop": "uQz59G_overlayBackdrop",
	"badge": "uQz59G_badge",
	"title": "uQz59G_title",
	"btnRow": "uQz59G_btnRow",
	"select": "uQz59G_select"
};

//#endregion
//#region node_modules/.pnpm/react@18.3.1/node_modules/react/cjs/react-jsx-runtime.production.min.js
var require_react_jsx_runtime_production_min = /* @__PURE__ */ __commonJS({ "node_modules/.pnpm/react@18.3.1/node_modules/react/cjs/react-jsx-runtime.production.min.js": ((exports) => {
	var f = require_react(), k = Symbol.for("react.element"), l = Symbol.for("react.fragment"), m = Object.prototype.hasOwnProperty, n = f.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED.ReactCurrentOwner, p = {
		key: !0,
		ref: !0,
		__self: !0,
		__source: !0
	};
	function q(c, a, g) {
		var b, d = {}, e = null, h = null;
		void 0 !== g && (e = "" + g);
		void 0 !== a.key && (e = "" + a.key);
		void 0 !== a.ref && (h = a.ref);
		for (b in a) m.call(a, b) && !p.hasOwnProperty(b) && (d[b] = a[b]);
		if (c && c.defaultProps) for (b in a = c.defaultProps, a) void 0 === d[b] && (d[b] = a[b]);
		return {
			$$typeof: k,
			type: c,
			key: e,
			ref: h,
			props: d,
			_owner: n.current
		};
	}
	exports.jsx = q;
	exports.jsxs = q;
}) });

//#endregion
//#region node_modules/.pnpm/react@18.3.1/node_modules/react/jsx-runtime.js
var require_jsx_runtime = /* @__PURE__ */ __commonJS({ "node_modules/.pnpm/react@18.3.1/node_modules/react/jsx-runtime.js": ((exports, module) => {
	module.exports = require_react_jsx_runtime_production_min();
}) });

//#endregion
//#region src/client/AdminPanel.tsx
var import_jsx_runtime = /* @__PURE__ */ __toESM(require_jsx_runtime());
function AdminPanel() {
	const [authStatus, setAuthStatus] = (0, import_react.useState)(null);
	const [overview, setOverview] = (0, import_react.useState)(null);
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [error, setError] = (0, import_react.useState)(null);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [editingUserId, setEditingUserId] = (0, import_react.useState)(null);
	const [initUsername, setInitUsername] = (0, import_react.useState)("admin");
	const [initDisplayName, setInitDisplayName] = (0, import_react.useState)("系统管理员");
	const [initPassword, setInitPassword] = (0, import_react.useState)("");
	const [initConfirm, setInitConfirm] = (0, import_react.useState)("");
	const [newUsername, setNewUsername] = (0, import_react.useState)("");
	const [newDisplayName, setNewDisplayName] = (0, import_react.useState)("");
	const [newPassword, setNewPassword] = (0, import_react.useState)("");
	const [newRole, setNewRole] = (0, import_react.useState)("user");
	const [newAllowShell, setNewAllowShell] = (0, import_react.useState)(false);
	const [newDailyReq, setNewDailyReq] = (0, import_react.useState)("0");
	const [newDailyTok, setNewDailyTok] = (0, import_react.useState)("0");
	const [newMonthlyTok, setNewMonthlyTok] = (0, import_react.useState)("0");
	const [submitting, setSubmitting] = (0, import_react.useState)(false);
	const [editModels, setEditModels] = (0, import_react.useState)([]);
	const [editPlugins, setEditPlugins] = (0, import_react.useState)([]);
	const [editDeniedTools, setEditDeniedTools] = (0, import_react.useState)([]);
	const [editAllowShell, setEditAllowShell] = (0, import_react.useState)(false);
	const [editDailyReq, setEditDailyReq] = (0, import_react.useState)("0");
	const [editDailyTok, setEditDailyTok] = (0, import_react.useState)("0");
	const [editMonthlyTok, setEditMonthlyTok] = (0, import_react.useState)("0");
	const [editNewPassword, setEditNewPassword] = (0, import_react.useState)("");
	const load = (0, import_react.useCallback)(async () => {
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
	(0, import_react.useEffect)(() => {
		load();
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
			window.location.reload();
		} catch (err) {
			setError(err instanceof Error ? err.message : "登录失败");
			setSubmitting(false);
		}
	};
	if (loading && !authStatus) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.panel,
		children: "正在加载多租户状态…"
	});
	if (authStatus?.needsBootstrap) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.panel,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: styles_module_css_default.title,
				children: "多租户权限管控 · 首次初始化"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "尚未创建管理员账号。初始化完成前不会拦截现有连接；创建管理员后，系统将启用账号密码登录与会话隔离。"
			})] }),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: error
			}),
			notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerOk,
				children: notice
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				className: styles_module_css_default.card,
				onSubmit: (e) => void handleBootstrap(e),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.grid,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "管理员用户名 *" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: initUsername,
								onChange: (e) => setInitUsername(e.target.value),
								required: true,
								minLength: 2
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "显示名称" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								value: initDisplayName,
								onChange: (e) => setInitDisplayName(e.target.value)
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "密码 * (至少 6 位)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								type: "password",
								value: initPassword,
								onChange: (e) => setInitPassword(e.target.value),
								required: true,
								minLength: 6
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: styles_module_css_default.field,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "确认密码 *" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								className: styles_module_css_default.input,
								type: "password",
								value: initConfirm,
								onChange: (e) => setInitConfirm(e.target.value),
								required: true,
								minLength: 6
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.btnRow,
					style: { marginTop: 12 },
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "submit",
						className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
						disabled: submitting,
						children: submitting ? "初始化中…" : "创建管理员并启用多租户"
					})
				})]
			})
		]
	});
	if (!authStatus?.authenticated) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.panel,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
				className: styles_module_css_default.title,
				children: "多租户账号登录"
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "请输入管理员账号密码以管理子用户与权限。"
			})] }),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: error
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				className: styles_module_css_default.card,
				onSubmit: (e) => void handleInlineLogin(e),
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.grid,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.field,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "用户名" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							className: styles_module_css_default.input,
							value: initUsername,
							onChange: (e) => setInitUsername(e.target.value),
							required: true
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.field,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "密码" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							className: styles_module_css_default.input,
							type: "password",
							value: initPassword,
							onChange: (e) => setInitPassword(e.target.value),
							required: true
						})]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.btnRow,
					style: { marginTop: 12 },
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "submit",
						className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
						disabled: submitting,
						children: submitting ? "登录中…" : "登录"
					})
				})]
			})
		]
	});
	if (authStatus.user?.role !== "admin") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.panel,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.card,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
				"当前登录：",
				authStatus.user?.displayName,
				" (",
				authStatus.user?.username,
				")"
			] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "普通子用户无权修改全局多租户与插件权限配置，如需调整请联系系统管理员。"
			})]
		})
	});
	const startEdit = (u$1) => {
		setEditingUserId(u$1.id);
		setEditModels([...u$1.allowedModels]);
		setEditPlugins([...u$1.allowedPlugins]);
		setEditDeniedTools([...u$1.deniedTools]);
		setEditAllowShell(u$1.allowShell);
		setEditDailyReq(String(u$1.quota.dailyRequests));
		setEditDailyTok(String(u$1.quota.dailyTokens));
		setEditMonthlyTok(String(u$1.quota.monthlyTokens));
		setEditNewPassword("");
		setNotice(null);
		setError(null);
	};
	const toggleInList = (list, item, setter) => {
		if (list.includes(item)) setter(list.filter((x$1) => x$1 !== item));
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
	const handleToggleDisable = async (u$1) => {
		setError(null);
		setNotice(null);
		try {
			await updateTenantUser(u$1.id, { disabled: !u$1.disabled });
			setNotice(u$1.disabled ? `已重新启用 ${u$1.username}` : `已禁用并强制下线 ${u$1.username}`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "操作失败");
		}
	};
	const handleRevoke = async (u$1) => {
		setError(null);
		try {
			await revokeTenantUser(u$1.id);
			setNotice(`已吊销 ${u$1.username} 的全部登录会话`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "操作失败");
		}
	};
	const handleDelete = async (u$1) => {
		if (!window.confirm(`确认删除用户 "${u$1.username}"？其历史会话文件将保留在磁盘但无法再登录。`)) return;
		setError(null);
		try {
			await deleteTenantUser(u$1.id);
			setNotice(`已删除用户 ${u$1.username}`);
			await load();
		} catch (err) {
			setError(err instanceof Error ? err.message : "删除失败");
		}
	};
	const editingUser = overview?.users.find((u$1) => u$1.id === editingUserId);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.panel,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.headerRow,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: styles_module_css_default.title,
					children: "多租户与权限管理"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: styles_module_css_default.subtitle,
					children: "集中管理子用户账号、会话与工作区隔离、插件/工具授权以及统一模型 API 配额"
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: styles_module_css_default.btn,
					onClick: () => void load(),
					disabled: loading,
					children: loading ? "刷新中…" : "刷新数据"
				})]
			}),
			error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerError,
				children: error
			}),
			notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: styles_module_css_default.bannerOk,
				children: notice
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				className: styles_module_css_default.card,
				onSubmit: (e) => void handleCreate(e),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.headerRow,
						style: { marginBottom: 10 },
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "新增用户" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: styles_module_css_default.subtitle,
							children: "普通子用户默认禁用本地 Shell 工具并分配独立工作区目录"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.grid,
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "用户名 *" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									value: newUsername,
									onChange: (e) => setNewUsername(e.target.value),
									placeholder: "如 zhangsan",
									required: true,
									minLength: 2
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "显示名称" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									value: newDisplayName,
									onChange: (e) => setNewDisplayName(e.target.value),
									placeholder: "如 张三"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "初始密码 * (≥6位)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "password",
									value: newPassword,
									onChange: (e) => setNewPassword(e.target.value),
									required: true,
									minLength: 6
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "角色" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									className: styles_module_css_default.select,
									value: newRole,
									onChange: (e) => setNewRole(e.target.value),
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "user",
										children: "普通子用户"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "admin",
										children: "管理员"
									})]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "每日请求配额 (0=不限)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: newDailyReq,
									onChange: (e) => setNewDailyReq(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "每日 Token 配额 (0=不限)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: newDailyTok,
									onChange: (e) => setNewDailyTok(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "每月 Token 配额 (0=不限)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: newMonthlyTok,
									onChange: (e) => setNewMonthlyTok(e.target.value)
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.headerRow,
						style: { marginTop: 12 },
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: styles_module_css_default.checkItem,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: newAllowShell,
								onChange: (e) => setNewAllowShell(e.target.checked)
							}), "允许使用本地 Shell/终端工具（高危，建议仅对受信任研发开放）"]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							className: `${styles_module_css_default.btn} ${styles_module_css_default.btnPrimary}`,
							disabled: submitting,
							children: submitting ? "创建中…" : "创建用户"
						})]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.card,
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", {
					style: {
						display: "block",
						marginBottom: 10
					},
					children: [
						"账号列表（共 ",
						overview?.users.length ?? 0,
						" 人）"
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.tableWrap,
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("table", {
						className: styles_module_css_default.table,
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "用户" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "角色 / 状态" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "会话数" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "Shell 权限" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "模型限制" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "今日 / 本月用量" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("th", { children: "操作" })
						] }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("tbody", { children: (overview?.users ?? []).map((u$1) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("tr", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: u$1.displayName }) }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.subtitle,
								children: u$1.username
							})] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("td", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `${styles_module_css_default.badge} ${u$1.role === "admin" ? "" : styles_module_css_default.badgeMuted}`,
									children: u$1.role === "admin" ? "管理员" : "子用户"
								}),
								" ",
								u$1.disabled && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeDanger}`,
									children: "已禁用"
								})
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: u$1.sessionCount ?? 0 }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: u$1.allowShell ? "允许" : "禁用" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: u$1.allowedModels.length === 0 ? "全部模型" : `${u$1.allowedModels.length} 个模型` }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: u$1.usage ? `${u$1.usage.daily.requests} 次 / ${u$1.usage.daily.totalTokens} tok (月 ${u$1.usage.monthlyTokens})` : "-" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.btnRow,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										onClick: () => startEdit(u$1),
										children: "权限与配额"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										onClick: () => void handleRevoke(u$1),
										children: "踢下线"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: styles_module_css_default.btn,
										onClick: () => void handleToggleDisable(u$1),
										children: u$1.disabled ? "启用" : "禁用"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: `${styles_module_css_default.btn} ${styles_module_css_default.btnDanger}`,
										onClick: () => void handleDelete(u$1),
										children: "删除"
									})
								]
							}) })
						] }, u$1.id)) })]
					})
				})]
			}),
			editingUser && overview && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: styles_module_css_default.card,
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.headerRow,
						style: { marginBottom: 12 },
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
							"编辑权限与 API 分配：",
							editingUser.displayName,
							" (",
							editingUser.username,
							")"
						] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: styles_module_css_default.btn,
							onClick: () => setEditingUserId(null),
							children: "取消"
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: styles_module_css_default.grid,
						style: { marginBottom: 12 },
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "重置密码（留空不修改）" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "password",
									value: editNewPassword,
									onChange: (e) => setEditNewPassword(e.target.value),
									placeholder: "输入新密码 (≥6位)"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "每日请求上限 (0=不限)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: editDailyReq,
									onChange: (e) => setEditDailyReq(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "每日 Token 上限 (0=不限)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: editDailyTok,
									onChange: (e) => setEditDailyTok(e.target.value)
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: styles_module_css_default.field,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "每月 Token 上限 (0=不限)" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: styles_module_css_default.input,
									type: "number",
									min: 0,
									value: editMonthlyTok,
									onChange: (e) => setEditMonthlyTok(e.target.value)
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						style: { marginBottom: 12 },
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
							className: styles_module_css_default.checkItem,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "checkbox",
								checked: editAllowShell,
								onChange: (e) => setEditAllowShell(e.target.checked)
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "允许本地 Shell / Terminal 工具" })]
						})
					}),
					overview.models.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						style: { marginBottom: 12 },
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "可用模型白名单" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: styles_module_css_default.subtitle,
								children: "（不勾选任何项表示允许全部已配置模型）"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: styles_module_css_default.checkGrid,
								children: overview.models.map((m$1) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: styles_module_css_default.checkItem,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: editModels.includes(m$1.id),
										onChange: () => toggleInList(editModels, m$1.id, setEditModels)
									}), m$1.label]
								}, m$1.id))
							})
						]
					}),
					overview.tools.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						style: { marginBottom: 12 },
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "禁用特定工具（勾选即对该用户隐藏并拦截）" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.checkGrid,
							children: overview.tools.map((t$1) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: styles_module_css_default.checkItem,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: editDeniedTools.includes(t$1.name),
										onChange: () => toggleInList(editDeniedTools, t$1.name, setEditDeniedTools)
									}),
									t$1.name,
									t$1.highRisk ? " (高危)" : ""
								]
							}, t$1.name))
						})]
					}),
					overview.plugins.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						style: { marginBottom: 12 },
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "允许使用的扩展插件" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: styles_module_css_default.checkGrid,
							children: overview.plugins.map((p$2) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: styles_module_css_default.checkItem,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: editPlugins.includes(p$2.id),
									onChange: () => toggleInList(editPlugins, p$2.id, setEditPlugins)
								}), p$2.name]
							}, p$2.id))
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: styles_module_css_default.btnRow,
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
	const [status, setStatus] = (0, import_react.useState)(null);
	const [username, setUsername] = (0, import_react.useState)("");
	const [password, setPassword] = (0, import_react.useState)("");
	const [error, setError] = (0, import_react.useState)(null);
	const [submitting, setSubmitting] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		let active = true;
		const check = () => {
			fetchAuthStatus().then((res) => {
				if (active) setStatus(res);
			}).catch(() => {});
		};
		check();
		const timer = window.setInterval(check, 15e3);
		return () => {
			active = false;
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
			window.location.reload();
		} catch (err) {
			setError(err instanceof Error ? err.message : "登录失败，请检查账号密码");
			setSubmitting(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.overlayBackdrop,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
			className: styles_module_css_default.overlayCard,
			onSubmit: (e) => void handleLogin(e),
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
					className: styles_module_css_default.title,
					children: "DeepSeek Harness 多租户登录"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: styles_module_css_default.subtitle,
					children: "当前实例已启用多租户权限管控，请使用管理员分配的账号密码登录。"
				})] }),
				error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: styles_module_css_default.bannerError,
					children: error
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.field,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "用户名" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						className: styles_module_css_default.input,
						value: username,
						onChange: (e) => setUsername(e.target.value),
						required: true,
						autoFocus: true,
						placeholder: "请输入用户名"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: styles_module_css_default.field,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { children: "密码" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						className: styles_module_css_default.input,
						type: "password",
						value: password,
						onChange: (e) => setPassword(e.target.value),
						required: true,
						placeholder: "请输入密码"
					})]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
	const [status, setStatus] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
		fetchAuthStatus().then(setStatus).catch(() => {});
	}, []);
	if (!status) return null;
	if (status.needsBootstrap) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.card,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.headerRow,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "多租户权限管控（待初始化）" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: styles_module_css_default.subtitle,
				children: "尚未创建管理员账号（当前不拦截现有连接）。请前往左侧“设置 → 多租户与权限”完成管理员初始化。"
			})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: `${styles_module_css_default.badge} ${styles_module_css_default.badgeMuted}`,
				children: "待初始化"
			})]
		})
	});
	if (status.user?.role !== "admin") return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: styles_module_css_default.card,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: styles_module_css_default.headerRow,
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: "多租户权限管控（已启用）" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: styles_module_css_default.subtitle,
				children: [
					"当前管理员：",
					status.user.displayName,
					" (",
					status.user.username,
					")。请在左侧“设置 → 多租户与权限”中管理子用户、插件工具权限与 API 配额。"
				]
			})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: styles_module_css_default.badge,
				children: "已激活"
			})]
		})
	});
}

//#endregion
//#region src/client/UserBadge.tsx
function UserBadge() {
	const [user, setUser] = (0, import_react.useState)(() => readInjectedUser());
	const [changing, setChanging] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		if (!user) fetchCurrentUser().then((loaded) => {
			if (loaded) setUser(loaded);
		});
	}, [user]);
	if (!user) return null;
	const handleChangePassword = async () => {
		const currentPassword = window.prompt("请输入当前密码：");
		if (!currentPassword) return;
		const newPassword = window.prompt("请输入新密码（至少 6 位）：");
		if (!newPassword || newPassword.length < 6) {
			window.alert("新密码长度不能少于 6 位");
			return;
		}
		setChanging(true);
		try {
			await changeMyPassword(currentPassword, newPassword);
			window.alert("密码修改成功，旧设备登录态已自动吊销。");
		} catch (err) {
			window.alert(err instanceof Error ? err.message : "修改密码失败");
		} finally {
			setChanging(false);
		}
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: styles_module_css_default.footerWidget,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: styles_module_css_default.userChip,
				title: `${user.displayName} (${user.username})`,
				children: user.displayName
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: styles_module_css_default.btn,
				onClick: () => void handleChangePassword(),
				disabled: changing,
				title: "修改登录密码",
				children: "改密"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: `${styles_module_css_default.btn} ${styles_module_css_default.btnDanger}`,
				onClick: () => void logoutCurrentUser(),
				title: "退出当前账号",
				children: "退出"
			})
		]
	});
}

//#endregion
//#region src/client/index.ts
const name = "dsh-multi-tenancy";
const inject = ["slots"];
function MultiTenancySectionIcon(props) {
	const size = props.size ?? 16;
	return (0, import_react.createElement)("svg", {
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 2,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": true
	}, (0, import_react.createElement)("path", { d: "M12 2L4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3z" }), (0, import_react.createElement)("circle", {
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