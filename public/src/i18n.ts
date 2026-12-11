// 文案解析：面向玩家的字串全部住在 locales/ 里，代码只持有 key 与参数。
// 纯数据 + 纯函数，不碰 DOM，Node 测试与浏览器共用同一份实现。
import zhCN from './locales/zh-CN.js';

export type LocaleId = 'zh-CN';
export type Catalog = Readonly<Record<string, string>>;
export type RefParams = Record<string, unknown>;
export interface KeyRef extends RefParams { $: string }

const CATALOGS: Record<LocaleId, Catalog> = { 'zh-CN': zhCN };
let current: LocaleId = 'zh-CN';

export const LOCALES: LocaleId[] = Object.keys(CATALOGS) as LocaleId[];
export const locale = (): LocaleId => current;
export function setLocale(id: string): void {
  if (id in CATALOGS) current = id as LocaleId;
}

// 参数里可以再嵌一个 key。日志因此存的是「引用」而不是烘焙好的译文，
// 换语言时整段历史都能重译，而不是留着一半旧语言。
export const ref = (key: string, params?: RefParams): KeyRef => ({ $: key, ...(params || {}) });

function isKeyRef(v: unknown): v is KeyRef {
  return !!v && typeof v === 'object' && '$' in v && typeof (v as KeyRef).$ === 'string';
}

function resolve(v: unknown): string {
  if (Array.isArray(v)) return v.map(resolve).filter((x) => x !== '').join(t('list.sep'));
  if (isKeyRef(v)) return t(v.$, v);
  return v == null ? '' : String(v);
}

export function t(key: string, params?: RefParams): string {
  const cat = CATALOGS[current] || zhCN;
  const raw = cat[key] != null ? cat[key] : zhCN[key];
  if (raw == null) return key; // 缺键就把 key 本身露出来，开发期一眼看得见
  return raw.replace(/\{(\w+)\}/g, (_, k: string) => resolve(params ? params[k] : undefined));
}
