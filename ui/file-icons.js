// File-type glyphs for the sidebar. Art comes from four Iconify collections
// (material-icon-theme, vscode-icons, catppuccin, tabler), inlined as strings so
// the bundle stays a single CSP-safe document. Every collection is keyed by the
// same semantic ids, so switching sets only swaps the art table.
// Do not hand-edit the art: ui/icon-sets.js is generated.

import { ICON_SETS, ICON_SET_IDS } from './icon-sets.js';

const FALLBACK_FILE = 'document';
const FALLBACK_DIR = 'folder-base';

const BY_NAME = {"package.json":"npm","package-lock.json":"lock","yarn.lock":"yarn","pnpm-lock.yaml":"pnpm","bun.lockb":"bun","tsconfig.json":"tsconfig","jsconfig.json":"jsconfig",".gitignore":"git",".gitattributes":"git",".gitmodules":"git",".gitlab-ci.yml":"gitlab",".editorconfig":"settings",".npmrc":"npm",".nvmrc":"nodejs",".dockerignore":"docker",".babelrc":"babel",".eslintignore":"eslint",".prettierignore":"prettier","docker-compose.yml":"docker","docker-compose.yaml":"docker","cmakelists.txt":"cmake","gemfile.lock":"gemfile","go.mod":"go","go.sum":"go","cargo.toml":"rust","cargo.lock":"lock","nginx.conf":"nginx","codeowners":"codeowners","citation.cff":"citation","robots.txt":"robots","favicon.ico":"favicon"};

const BY_STEM = {"package":"npm","readme":"readme","changelog":"changelog","history":"changelog","contributing":"contributing","license":"license","licence":"license","copying":"license","notice":"license","dockerfile":"docker","makefile":"makefile","cmakelists":"cmake","gemfile":"gemfile","cargo":"rust","requirements":"python","pyproject":"python","vite":"vite","vitest":"vitest","jest":"jest","webpack":"webpack","babel":"babel","tsconfig":"tsconfig","jsconfig":"jsconfig","tailwind":"tailwindcss","next":"next","nuxt":"nuxt","prisma":"prisma","nginx":"nginx","robots":"robots","codeowners":"codeowners","citation":"citation","eslint":"eslint","prettier":"prettier","playwright":"playwright","cypress":"cypress","storybook":"storybook",".env":"settings"};

const BY_EXT = {"js":"javascript","mjs":"javascript","cjs":"javascript","jsx":"react","ts":"typescript","mts":"typescript","cts":"typescript","tsx":"react-ts","vue":"vue","svelte":"svelte","astro":"astro","html":"html","htm":"html","xhtml":"html","css":"css","scss":"sass","sass":"sass","less":"less","styl":"stylus","json":"json","jsonc":"json","json5":"json","webmanifest":"json","yaml":"yaml","yml":"yaml","toml":"toml","xml":"xml","xsl":"xml","xslt":"xml","svg":"svg","ini":"settings","cfg":"settings","conf":"settings","properties":"settings","env":"settings","editorconfig":"settings","plist":"settings","md":"markdown","markdown":"markdown","mdx":"mdx","rst":"document","adoc":"document","txt":"document","doc":"word","docx":"word","rtf":"word","graphql":"graphql","gql":"graphql","py":"python","pyi":"python","ipynb":"jupyter","java":"java","kt":"kotlin","kts":"kotlin","c":"c","h":"c","cpp":"cpp","cc":"cpp","cxx":"cpp","hpp":"cpp","hh":"cpp","hxx":"cpp","cs":"csharp","csproj":"csharp","rs":"rust","go":"go","php":"php","rb":"ruby","rake":"ruby","gemspec":"ruby","swift":"swift","dart":"dart","ex":"elixir","exs":"elixir","erl":"erlang","hrl":"erlang","lua":"lua","r":"r","jl":"julia","hs":"haskell","lhs":"haskell","clj":"clojure","cljs":"clojure","cljc":"clojure","edn":"clojure","scala":"scala","sc":"scala","groovy":"groovy","gradle":"gradle","ml":"ocaml","mli":"ocaml","fs":"fsharp","fsx":"fsharp","fsproj":"fsharp","pl":"perl","pm":"perl","nim":"nim","zig":"zig","cr":"crystal","elm":"elm","lisp":"lisp","el":"lisp","scm":"lisp","rkt":"lisp","sol":"solidity","asm":"assembly","s":"assembly","wasm":"webassembly","wat":"webassembly","f":"fortran","f90":"fortran","f95":"fortran","for":"fortran","pas":"pascal","pp":"pascal","cob":"cobol","cbl":"cobol","ada":"ada","adb":"ada","pro":"prolog","ps1":"powershell","psm1":"powershell","psd1":"powershell","sh":"console","bash":"console","zsh":"console","fish":"console","bat":"console","cmd":"console","sql":"database","db":"database","sqlite":"database","sqlite3":"database","tf":"terraform","tfvars":"terraform","hcl":"terraform","nix":"nix","vim":"vim","tex":"tex","latex":"tex","sty":"tex","cls":"tex","png":"image","jpg":"image","jpeg":"image","gif":"image","webp":"image","bmp":"image","avif":"image","tiff":"image","psd":"image","icns":"image","ico":"favicon","woff":"font","woff2":"font","ttf":"font","otf":"font","eot":"font","mp3":"audio","wav":"audio","flac":"audio","ogg":"audio","m4a":"audio","aac":"audio","mp4":"video","mov":"video","webm":"video","mkv":"video","avi":"video","pdf":"pdf","ppt":"powerpoint","pptx":"powerpoint","xls":"table","xlsx":"table","csv":"table","tsv":"table","zip":"zip","tar":"zip","gz":"zip","tgz":"zip","rar":"zip","7z":"zip","bz2":"zip","xz":"zip","exe":"exe","msi":"exe","app":"exe","dmg":"exe","deb":"exe","rpm":"exe","jar":"jar","war":"jar","dll":"dll","so":"dll","dylib":"dll","o":"dll","epub":"epub","mobi":"epub","key":"key","pem":"key","pfx":"key","p12":"key","gpg":"key","asc":"key","ppk":"key","crt":"certificate","cer":"certificate","csr":"certificate","log":"log","diff":"diff","patch":"diff","lock":"lock","mmd":"mermaid","proto":"proto","http":"http","rest":"http","uml":"uml","puml":"uml","apk":"android","aab":"android","ipa":"android"};

const DIRS = {"src":"folder-src","source":"folder-src","node_modules":"folder-node",".git":"folder-git","public":"folder-public","static":"folder-public","assets":"folder-images","images":"folder-images","img":"folder-images","icons":"folder-images","dist":"folder-dist","build":"folder-dist","out":"folder-dist","output":"folder-dist",".next":"folder-dist","test":"folder-test","tests":"folder-test","__tests__":"folder-test","spec":"folder-test","specs":"folder-test","e2e":"folder-test","docs":"folder-docs","doc":"folder-docs","scripts":"folder-scripts","script":"folder-scripts","components":"folder-components","pages":"folder-routes","routes":"folder-routes","api":"folder-api","config":"folder-config","configs":"folder-config",".config":"folder-config",".github":"folder-github",".vscode":"folder-vscode","coverage":"folder-coverage","lib":"folder-lib","libs":"folder-lib","packages":"folder-packages","vendor":"folder-packages","third_party":"folder-packages","styles":"folder-css","css":"folder-css","utils":"folder-utils","util":"folder-utils","helpers":"folder-utils"};

function baseName(name) {
  const s = String(name || '');
  const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  return (i >= 0 ? s.slice(i + 1) : s).toLowerCase();
}

/** Icon id for a file name or path. */
export function fileIconId(name) {
  const base = baseName(name);
  if (!base) return FALLBACK_FILE;
  if (BY_NAME[base]) return BY_NAME[base];
  if (/\.d\.[cm]?ts$/.test(base)) return 'typescript-def';
  if (base === '.env' || base.startsWith('.env.') || base === '.envrc') return 'settings';
  const dot = base.indexOf('.');
  if (dot > 0) {
    const stem = base.slice(0, dot);
    if (BY_STEM[stem]) return BY_STEM[stem];
  } else if (BY_STEM[base]) {
    return BY_STEM[base];
  }
  const ext = base.slice(base.lastIndexOf('.') + 1);
  return BY_EXT[ext] || FALLBACK_FILE;
}

/** Icon id for a directory name. */
export function dirIconId(name, isOpen, isRoot) {
  const base = isRoot ? '' : baseName(name);
  const id = isRoot ? 'folder-git' : DIRS[base] || FALLBACK_DIR;
  return isOpen ? id + '-open' : id;
}

let activeSet = ICON_SET_IDS[0];
let contrastTarget = 3.2;

const cache = new Map();

/** Colour tone the sidebar is currently rendered in. */
function tone() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function iconSetIds() {
  return ICON_SET_IDS.slice();
}

export function currentIconSet() {
  return activeSet;
}

/** Swap the art table. Returns the id that ended up active. */
export function setIconSet(id) {
  activeSet = ICON_SET_IDS.includes(id) ? id : ICON_SET_IDS[0];
  cache.clear();
  return activeSet;
}

/** Contrast the light-mode tint aims for (higher = darker artwork). */
export function setIconContrast(value) {
  const n = Number(value);
  contrastTarget = Number.isFinite(n) ? Math.min(5.5, Math.max(1.4, n)) : 3.2;
  cache.clear();
  return contrastTarget;
}

export function iconContrast() {
  return contrastTarget;
}

/* --------------------------------------------------- light-mode tint */

const COLOR_RE = /(fill|stroke|stop-color)="(#[0-9a-fA-F]{3,8})"/g;

const hexToRgb = (hex) => {
  const h = hex.replace('#', '');
  const full = h.length <= 4 ? h.slice(0, 3).split('').map((c) => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
};

const linear = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

const luminance = ([r, g, b]) =>
  0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);

const contrastOnWhite = (rgb) => 1.05 / (luminance(rgb) + 0.05);

const toHsl = ([r, g, b]) => {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rr) h = ((gg - bb) / d + (gg < bb ? 6 : 0)) / 6;
  else if (max === gg) h = ((bb - rr) / d + 2) / 6;
  else h = ((rr - gg) / d + 4) / 6;
  return [h, s, l];
};

const toRgb = ([h, s, l]) => {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
};

const toHex = (rgb) =>
  '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

/** Same hue and saturation, only as dark as it has to be. */
function darkenForWhite(hex, target) {
  const rgb = hexToRgb(hex);
  const [h, s, l0] = toHsl(rgb);
  const sat = Math.min(1, s * 1.1 + (s < 0.15 ? 0.06 : 0));
  for (let l = l0; l >= 0.08; l -= 0.01) {
    const candidate = toRgb([h, sat, l]);
    if (contrastOnWhite(candidate) >= target) return toHex(candidate);
  }
  return toHex(toRgb([h, sat, 0.08]));
}

/**
 * Light-background tint. Hues are preserved; only colours that would wash out on
 * white are pushed down until they reach `target`. Near-white "paper" fills of
 * two-tone icons are left alone so the artwork does not turn grey.
 */
export function tintForLight(svg) {
  const target = contrastTarget;
  const colors = [...svg.matchAll(COLOR_RE)].map((m) => m[2]);
  if (!colors.length) return svg;
  const readable = colors.some((c) => contrastOnWhite(hexToRgb(c)) >= target);
  return svg.replace(COLOR_RE, (match, prop, value) => {
    const rgb = hexToRgb(value);
    if (contrastOnWhite(rgb) >= target) return match;
    if (readable && luminance(rgb) > 0.9) return match;
    return `${prop}="${darkenForWhite(value, target)}"`;
  });
}

function art(id) {
  const set = ICON_SETS[activeSet];
  if (!set) return '';
  const light = tone() === 'light';
  const official = light && set.light[id] !== undefined ? set.svg[set.light[id]] : null;
  const index = set.dark[id] !== undefined ? set.dark[id] : set.dark[FALLBACK_FILE];
  const base = official || (index === undefined ? '' : set.svg[index]);
  if (!base) return '';
  // Official light art is the starting point, but it is not always readable on
  // white either, so it goes through the same tint.
  return light ? tintForLight(base) : base;
}

function glyph(id) {
  const key = `${activeSet}|${tone()}|${contrastTarget}|${id}`;
  let el = cache.get(key);
  if (!el) {
    const html = art(id);
    if (!html) return null;
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    el = tpl.content.firstElementChild;
    el.setAttribute('class', 'fi');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('focusable', 'false');
    cache.set(key, el);
  }
  return el.cloneNode(true);
}

/** Fresh <svg> for a file name or path. */
export function fileIconEl(name) {
  return glyph(fileIconId(name));
}

/** Fresh <svg> for a directory. */
export function dirIconEl(name, isOpen, isRoot) {
  return glyph(dirIconId(name, isOpen, isRoot));
}
