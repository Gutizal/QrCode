#!/usr/bin/env node
// Diagnóstico do Liquid Glass / blur da barra de abas num app Expo.
// Uso: node check-glass.mjs [raiz-do-app]   (padrão: pasta atual)
// Cada achado traz a condição que ele quebra: [1] barra nativa, [2] conteúdo por baixo, [3] SDK/build.
// Sai com código 1 quando há algum ❌.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, dirname, basename } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.argv[2] ?? process.cwd();
const findings = [];
const add = (icon, cond, msg) => findings.push({ icon, cond, msg });
const ok = (c, m) => add('✅', c, m);
const info = (c, m) => add('ℹ️ ', c, m);
const warn = (c, m) => add('⚠️ ', c, m);
const fail = (c, m) => add('❌', c, m);

const readText = (p) => { try { return readFileSync(p, 'utf8'); } catch { return null; } };
const readJSON = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const major = (v) => { const m = String(v ?? '').match(/(\d+)/); return m ? Number(m[1]) : null; };
const rel = (p) => relative(root, p) || '.';
const run = (cmd, args) => {
  try { return execFileSync(cmd, args, { cwd: root, encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return null; }
};

// ---------- pacotes ----------
const pkg = readJSON(join(root, 'package.json'));
if (!pkg) { console.error(`package.json não encontrado em ${root}`); process.exit(2); }
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const modDir = (name) => join(root, 'node_modules', name);
const installed = (name) => readJSON(join(modDir(name), 'package.json'));

const expoPkg = installed('expo');
if (!expoPkg) warn(3, 'node_modules ausente: instale as dependências e rode de novo para o diagnóstico ver as versões reais.');
const sdk = major(expoPkg?.version ?? deps.expo);
if (sdk == null) fail(3, '`expo` não está nas dependências.');
else if (sdk < 54) fail(1, `Expo SDK ${sdk}: as abas nativas e o expo-glass-effect pedem o SDK 54+. Atualize o SDK.`);
else ok(3, `Expo SDK ${sdk}.`);

const router = installed('expo-router');
let nativeTabsPath = null;
let standaloneIconLabel = false;
if (router) {
  const exp = router.exports ?? {};
  const hasPath = (sub) => `./${sub}` in exp || existsSync(join(modDir('expo-router'), `${sub}.js`)) || existsSync(join(modDir('expo-router'), `${sub}.d.ts`));
  if (hasPath('native-tabs')) nativeTabsPath = 'expo-router/native-tabs';
  else if (hasPath('unstable-native-tabs')) nativeTabsPath = 'expo-router/unstable-native-tabs';
  const idx = readText(join(modDir('expo-router'), 'build', 'native-tabs', 'index.d.ts')) ?? '';
  standaloneIconLabel = [...idx.matchAll(/^export \{([^}]*)\} from/gm)].some((m) => /\b(Icon|Label)\b/.test(m[1]));
  if (nativeTabsPath) ok(1, `expo-router ${router.version}: abas nativas em '${nativeTabsPath}' (Icon/Label ${standaloneIconLabel ? 'importados separados' : 'em NativeTabs.Trigger.*'}).`);
  else fail(1, `expo-router ${router.version} não tem abas nativas. Atualize o SDK.`);
} else if (deps['expo-router']) {
  warn(1, 'expo-router está no package.json, mas não em node_modules.');
}

// ---------- config do Expo ----------
function loadExpoConfig() {
  const dyn = ['app.config.ts', 'app.config.js', 'app.config.mjs', 'app.config.cjs'].find((f) => existsSync(join(root, f)));
  if (dyn) {
    const out = run('npx', ['--no-install', 'expo', 'config', '--json', '--type', 'public']);
    if (out && out.includes('{')) {
      try { return { config: JSON.parse(out.slice(out.indexOf('{'))), source: `${dyn} (via expo config)` }; } catch { /* cai no texto */ }
    }
    return { config: null, text: readText(join(root, dyn)) ?? '', source: dyn };
  }
  const app = readJSON(join(root, 'app.json'));
  return { config: app?.expo ?? app, text: '', source: 'app.json' };
}
const { config, text: configText, source: configSource } = loadExpoConfig();

if (config) {
  if (config.ios?.infoPlist?.UIDesignRequiresCompatibility === true) {
    fail(3, `${configSource}: ios.infoPlist.UIDesignRequiresCompatibility = true. Isso desliga o Liquid Glass. Remova a chave.`);
  } else ok(3, `${configSource}: sem UIDesignRequiresCompatibility.`);
} else if (/UIDesignRequiresCompatibility/.test(configText ?? '')) {
  warn(3, `${configSource} cita UIDesignRequiresCompatibility, e não deu para avaliar o valor. Garanta que ele não é true.`);
} else if (configSource !== 'app.json' || existsSync(join(root, 'app.json'))) {
  info(3, `${configSource}: não foi possível ler a config resolvida. Confira ios.infoPlist manualmente.`);
}

if (deps['expo-updates']) {
  const rv = config?.runtimeVersion;
  if (rv && typeof rv === 'object' && rv.policy === 'fingerprint') ok(3, 'runtimeVersion usa a policy fingerprint: um OTA não chega a um binário com código nativo diferente.');
  else warn(3, `expo-updates com runtimeVersion ${JSON.stringify(rv ?? '(padrão)')}: um OTA pode chegar a um binário sem expo-glass-effect/expo-blur. Mudança nativa = novo eas build + envio para a loja. Considere { "policy": "fingerprint" }.`);
}

// ---------- pasta ios/ nativa ----------
const iosDir = join(root, 'ios');
if (existsSync(iosDir)) {
  const tracked = (run('git', ['ls-files', 'ios']) ?? '').trim().length > 0;
  const plists = readdirSync(iosDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !/^(Pods|build)$/.test(e.name))
    .map((e) => join(iosDir, e.name, 'Info.plist'))
    .filter(existsSync);
  for (const p of plists) {
    if (/<key>UIDesignRequiresCompatibility<\/key>\s*<true\s*\/>/.test(readText(p) ?? '')) {
      fail(3, `${rel(p)}: UIDesignRequiresCompatibility = true no Info.plist nativo. Isso desliga o Liquid Glass.`);
    }
  }
  if (tracked) warn(3, 'A pasta ios/ está no git: o EAS usa os arquivos nativos dela, e mudanças no app.json não chegam ao binário. Edite o nativo ou rode `npx expo prebuild --clean`.');
}

// ---------- eas.json ----------
const eas = readJSON(join(root, 'eas.json'));
if (!eas) {
  info(3, 'Sem eas.json. Se o build é local, confira com `xcodebuild -version` que o Xcode é 26+.');
} else {
  const profiles = eas.build ?? {};
  const resolve = (name, seen = new Set()) => {
    const p = profiles[name] ?? {};
    if (!p.extends || seen.has(name)) return p;
    seen.add(name);
    const base = resolve(p.extends, seen);
    return { ...base, ...p, ios: { ...base.ios, ...p.ios } };
  };
  const noImage = [];
  for (const name of Object.keys(profiles)) {
    const img = resolve(name).ios?.image;
    if (!img) { noImage.push(name); continue; }
    const x = String(img).match(/xcode-?(\d+)/i);
    if (img === 'latest') ok(3, `eas.json perfil "${name}": ios.image "latest".`);
    else if (x && Number(x[1]) < 26) fail(3, `eas.json perfil "${name}": ios.image "${img}" usa Xcode ${x[1]}, e o binário sai sem Liquid Glass. Use uma imagem com Xcode 26+ ("latest").`);
    else if (x) ok(3, `eas.json perfil "${name}": ios.image "${img}" (Xcode ${x[1]}).`);
    else warn(3, `eas.json perfil "${name}": ios.image "${img}". Confira no log do build que o Xcode é 26+.`);
  }
  if (noImage.length) warn(3, `eas.json perfis sem ios.image (${noImage.join(', ')}): a imagem padrão depende do SDK. Confira no log do build que o Xcode é 26+, ou fixe "image": "latest".`);
}

// ---------- layouts e telas ----------
const appDir = ['app', 'src/app'].map((d) => join(root, d)).find((d) => existsSync(d));
const walk = (dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.[jt]sx?$/.test(e.name)) out.push(p);
  }
  return out;
};

if (!appDir) {
  info(1, 'Sem pasta app/ (expo-router). Procure manualmente o navegador de abas (createBottomTabNavigator).');
} else {
  const files = walk(appDir);
  const tabDirs = [];
  for (const f of files.filter((p) => /^_layout\.[jt]sx?$/.test(basename(p)))) {
    const src = readText(f) ?? '';
    const native = src.match(/from\s+['"](expo-router\/(?:unstable-)?native-tabs)['"]/);
    const jsTabs = /import\s*\{[^}]*\bTabs\b[^}]*\}\s*from\s*['"]expo-router(?:\/js-tabs|\/tabs)?['"]/.test(src) || /createBottomTabNavigator/.test(src);
    if (!native && !jsTabs) continue;
    tabDirs.push(dirname(f));

    if (native) {
      ok(1, `${rel(f)}: usa NativeTabs (${native[1]}).`);
      if (nativeTabsPath && native[1] !== nativeTabsPath) warn(1, `${rel(f)}: importa de '${native[1]}'. A versão instalada usa '${nativeTabsPath}'.`);
      const imp = src.match(/import\s*\{([^}]*)\}\s*from\s*['"]expo-router\/(?:unstable-)?native-tabs['"]/);
      if (router && imp && /\b(Icon|Label)\b/.test(imp[1]) && !standaloneIconLabel) {
        fail(1, `${rel(f)}: importa Icon/Label separados, e a versão instalada não exporta isso. Use <NativeTabs.Trigger.Icon> e <NativeTabs.Trigger.Label>.`);
      }
      if (/<NativeTabs[^.>][^>]*\b(backgroundColor|blurEffect|disableTransparentOnScrollEdge)=/.test(src)) {
        info(1, `${rel(f)}: backgroundColor/blurEffect/disableTransparentOnScrollEdge no NativeTabs só valem no iOS 18 e anteriores. No iOS 26+ o sistema desenha a barra.`);
      }
    }
    if (jsTabs && !native) {
      warn(1, `${rel(f)}: barra em JS (Tabs/createBottomTabNavigator). Ela não vira Liquid Glass no iOS 26. Para a barra do sistema, migre para NativeTabs (caminho A).`);
      if (/tabBarBackground/.test(src) && !/position\s*:\s*['"]absolute['"]/.test(src)) {
        fail(2, `${rel(f)}: há tabBarBackground sem position: 'absolute' no tabBarStyle. O conteúdo não passa por baixo, e o blur fica chapado.`);
      }
      const bg = src.match(/tabBarStyle[\s\S]{0,400}?backgroundColor\s*:\s*(['"`])([^'"`]+)\1/);
      if (bg && !/transparent|rgba\(.*,\s*0(\.\d+)?\s*\)/i.test(bg[2])) {
        warn(2, `${rel(f)}: tabBarStyle.backgroundColor "${bg[2]}" parece sólido e cobre o blur. Use 'transparent' no iOS (heurística, confira o código).`);
      }
    }
  }
  if (!tabDirs.length) info(1, `Nenhum layout de abas encontrado em ${rel(appDir)}/.`);

  // Telas dentro dos grupos de abas
  for (const f of files) {
    if (/^_layout\./.test(basename(f)) || !tabDirs.some((d) => f.startsWith(d + '/'))) continue;
    const src = readText(f) ?? '';
    for (const tag of src.match(/<SafeAreaView\b[^>]*>/g) ?? []) {
      const edges = tag.match(/edges=\{?\[([^\]]*)\]/);
      if (!edges || /['"]bottom['"]/.test(edges[1])) {
        warn(2, `${rel(f)}: SafeAreaView cobre a borda de baixo, e o conteúdo para antes da barra. Use edges={['top']} ou deixe o inset para o scroll.`);
        break;
      }
    }
    if (/paddingBottom\s*:\s*(insets\.bottom|tabBarHeight|\d{2,})/.test(src) && !/contentContainerStyle/.test(src)) {
      warn(2, `${rel(f)}: paddingBottom fixo fora do contentContainerStyle pode cortar o conteúdo antes da barra.`);
    }
  }
}

// ---------- pacotes de vidro ----------
for (const name of ['expo-glass-effect', 'expo-blur']) {
  if (deps[name] && !installed(name)) warn(3, `${name} está no package.json, mas não em node_modules.`);
  else if (deps[name]) info(3, `${name} ${installed(name).version} instalado. É código nativo: depois de instalar ou atualizar, gere um novo binário.`);
}

// ---------- saída ----------
const order = { '❌': 0, '⚠️ ': 1, 'ℹ️ ': 2, '✅': 3 };
findings.sort((a, b) => order[a.icon] - order[b.icon] || a.cond - b.cond);
const names = { 1: 'barra nativa', 2: 'conteúdo por baixo', 3: 'SDK/build' };
console.log(`\nDiagnóstico Liquid Glass: ${root}\n`);
for (const f of findings) console.log(`${f.icon} [${f.cond} ${names[f.cond]}] ${f.msg}`);
const fails = findings.filter((f) => f.icon === '❌').length;
const warns = findings.filter((f) => f.icon === '⚠️ ').length;
console.log(`\n${fails} ❌  ${warns} ⚠️   (fora do alcance do script: aparelho com iOS 26+, Reduzir Transparência e o Xcode real no log do build)\n`);
process.exit(fails ? 1 : 0);
