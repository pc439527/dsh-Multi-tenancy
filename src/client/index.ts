import { createElement } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { AdminPanel } from './AdminPanel.tsx'
import { LoginOverlay } from './LoginOverlay.tsx'
import { SetupCard } from './SetupCard.tsx'
import { TenantWorkbench } from './TenantWorkbench.tsx'

export const name = 'dsh-multi-tenancy'
export const inject = ['slots'] as const
const WORKBENCH_PANEL_ID = 'multi-tenancy-console'

interface SlotsServiceLike {
  inject(slotName: string, callback: () => () => void): () => void
  register(options: Record<string, unknown>, component: unknown): () => void
}

function MultiTenancySectionIcon(props: { size?: number }) {
  const size = props.size ?? 16
  return createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
    },
    createElement('path', { d: 'M12 2L4 5v6c0 5.25 3.4 10.15 8 11 4.6-.85 8-5.75 8-11V5l-8-3z' }),
    createElement('circle', { cx: 12, cy: 11, r: 2.5 }),
  )
}

export function apply(ctx: Context): void {
  try {
    const slots = (ctx as unknown as { slots?: SlotsServiceLike }).slots
    if (!slots) return

    // 0. 左侧导航栏独立入口 + 主内容区全屏工作台（参照 WeKnora 知识库样式）
    slots.inject('main', () =>
      slots.register(
        {
          name: 'main',
          key: WORKBENCH_PANEL_ID,
        },
        TenantWorkbench,
      ),
    )

    slots.inject('sidebar.panellist', () =>
      slots.register(
        {
          name: 'sidebar.panellist',
          id: WORKBENCH_PANEL_ID,
          order: 29,
          label: () => '多租户控制台',
        },
        MultiTenancySectionIcon,
      ),
    )

    // 1. 全局浮层：已启用多租户但未登录时弹出模态登录框（兼容 Desktop 与 Web 端）
    slots.inject('shell.overlay', () =>
      slots.register(
        {
          name: 'shell.overlay',
          id: 'multi-tenancy-login-overlay',
          order: 100,
        },
        LoginOverlay,
      ),
    )

    // 2. DSH 原生设置页导航与主面板（账号信息、改密、退出、初始化向导与管理台）
    slots.inject('settings.section', () =>
      slots.register(
        {
          name: 'settings.section',
          id: 'multi-tenancy-admin',
          order: 45,
          label: () => '账号与多租户',
        },
        AdminPanel,
      ),
    )

    slots.inject('settings.section.icon', () =>
      slots.register(
        {
          name: 'settings.section.icon',
          id: 'multi-tenancy-admin',
          order: 45,
        },
        MultiTenancySectionIcon,
      ),
    )

    // 3. DSH 原生「通用设置」中的当前登录账号卡片（支持所有已登录用户查看账号、修改密码与退出登录）
    slots.inject('settings.general.item', () =>
      slots.register(
        {
          name: 'settings.general.item',
          id: 'multi-tenancy-setup-card',
          order: 15,
        },
        SetupCard,
      ),
    )
  } catch (error) {
    // 遵循 dsh-plugin-dev-guide all-or-nothing boot 防护：客户端插件初始化失败不阻塞整页渲染
    console.error('[dsh-multi-tenancy/client] init failed:', error)
  }
}
