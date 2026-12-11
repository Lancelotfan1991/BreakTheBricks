import ui from './zh-CN/ui.js';
import world from './zh-CN/world.js';
import log from './zh-CN/log.js';
import type { Catalog } from '../i18n.js';

const catalog: Catalog = { ...world, ...log, ...ui };
export default catalog;
