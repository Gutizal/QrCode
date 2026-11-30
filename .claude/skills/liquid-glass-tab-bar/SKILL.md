---
name: liquid-glass-tab-bar
description: Liquid Glass e blur da barra de abas no iOS em apps Expo/React Native (expo-router native tabs, expo-blur, expo-glass-effect, UITabBar). Use ao criar ou alterar a tab bar/bottom bar com efeito de vidro, quando o vidro sai chapado, opaco ou some no build de produção/TestFlight, ou ao criar botões e cards de vidro.
---

# Liquid Glass na barra de abas

O vidro dos apps de referência (McDonald's, Booksy) vem da `UITabBar` nativa, e não de uma biblioteca. O iOS 26+ desenha o **Liquid Glass**: uma pílula flutuante que refrata o conteúdo por trás. O iOS 18 e anteriores desenham um **material** fosco (`systemChromeMaterial`). O vidro só aparece quando o app cumpre três **condições**:

1. **Barra nativa**: as abas são `NativeTabs` (`UITabBar`), e não uma barra desenhada em JS.
2. **Conteúdo por baixo**: a tela rola por trás da barra. Vidro sem nada por trás vira cor chapada.
3. **SDK novo**: o binário de produção é compilado com o Xcode 26+ (SDK do iOS 26+).

Todo caso de "em produção não ficou igual" é uma condição quebrada. Cada passo abaixo verifica uma delas.

## Passo 1: Diagnóstico

Na raiz do app:

    node <pasta-desta-skill>/scripts/check-glass.mjs

O script lê `package.json`, a config do Expo, `eas.json`, a pasta `ios/` e os layouts e telas de `app/`. Ele marca cada achado com ✅ ⚠️ ❌ e o número da condição que ele quebra.

Depois leia a API da versão instalada. Os tipos em `node_modules` mandam, e os exemplos desta skill são do SDK 58:
- abas nativas: `node_modules/expo-router/build/native-tabs/types.d.ts` e `common/elements.d.ts`
- vidro: `node_modules/expo-glass-effect/build/GlassView.types.d.ts`
- blur: `node_modules/expo-blur/build/BlurView.types.d.ts`

**Pronto quando:** cada ❌ e ⚠️ tem a causa anotada, e você sabe o caminho de import e a forma de `Icon`/`Label` da versão instalada.

## Passo 2: Escolha o caminho

| O design pede | Caminho |
|---|---|
| Barra igual à do sistema (o caso McDonald's/Booksy) | **A. Native tabs**, o padrão. Siga abaixo. |
| Barra com layout próprio (botão central saltado, formato custom) e vidro fosco | **B.** JS tabs + `expo-blur`: [references/blur-js-tabs.md](references/blur-js-tabs.md) |
| Elementos soltos de vidro: FAB, card, barra flutuante própria | **C.** `expo-glass-effect`: [references/glass-view.md](references/glass-view.md) |

Só o caminho A entrega o Liquid Glass da barra do sistema, com o encolher ao rolar e a aba de busca separada. Escolha B apenas quando o design exige algo que a `UITabBar` não faz, e diga isso ao usuário: no iOS 26, B fica com material fosco em vez de Liquid Glass. C combina com A (botões de vidro sobre telas com native tabs).

## Passo 3: Caminho A (native tabs)

```tsx
// app/(tabs)/_layout.tsx
import { NativeTabs } from 'expo-router/native-tabs';

export default function TabLayout() {
  return (
    <NativeTabs minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        <NativeTabs.Trigger.Label>Início</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="agenda">
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_month" />
        <NativeTabs.Trigger.Label>Agenda</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="busca" role="search">
        <NativeTabs.Trigger.Label>Buscar</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
```

O formato muda com a versão. No SDK 58, o import vem de `expo-router/native-tabs`, e `Icon`/`Label`/`Badge` ficam dentro de `NativeTabs.Trigger.*`. No SDK 54, o import vem de `expo-router/unstable-native-tabs`, com `Icon` e `Label` importados separados. Entre esses SDKs, siga os tipos instalados.

Regras das telas (condição 2):
- O primeiro scroll de cada tela de aba (`ScrollView`, `FlatList`, `FlashList`) é o conteúdo principal. No iOS, esse primeiro scroll ganha inset automático, e o conteúdo passa por baixo da barra.
- O espaço inferior fica por conta do inset automático. Containers da tela vão até a borda de baixo, sem `SafeAreaView` com borda `bottom`, sem `paddingBottom` com a altura da barra e sem `marginBottom` fixo.
- No iOS 26+, o sistema desenha o fundo da barra. `backgroundColor`, `blurEffect`, `shadowColor` e `disableTransparentOnScrollEdge` só valem no iOS 18 e anteriores. Para a cor de ícones e textos, use `tintColor`, `iconColor` e `labelStyle`.

**Pronto quando:** nenhuma rota dessas abas usa `Tabs` de `expo-router`, `expo-router/js-tabs` ou `@react-navigation/bottom-tabs`, e cada tela de aba vai até a borda de baixo, com o scroll como conteúdo principal.

## Passo 4: Build de produção (condição 3)

Confira todos os itens. Cada um já causou o caso "funciona no dev, não funciona em prd":

1. **Xcode 26+.** No `eas.json`, o perfil do build da loja (normalmente `production`) usa um `ios.image` com Xcode 26+ (`"latest"` serve). Uma imagem fixada numa versão antiga gera um binário sem Liquid Glass, mesmo com o dev funcionando. Em build local, confira com `xcodebuild -version`. No EAS, confira a versão do Xcode no log do build.
2. **`UIDesignRequiresCompatibility`** fica ausente ou `false` em `ios.infoPlist`. Com `true`, o app compilado com o SDK do iOS 26 roda com o visual antigo. O SDK do iOS 27 ignora essa chave, mas remova assim mesmo.
3. **Pasta `ios/` no git.** Quando ela está versionada, o EAS usa o `Info.plist` dela, e mudanças no `app.json` não chegam ao binário. Edite o `Info.plist` nativo ou rode `npx expo prebuild --clean`.
4. **Código nativo pede binário novo.** Instalar ou atualizar `expo-glass-effect`, `expo-blur`, `expo-router` ou `react-native-screens` exige `eas build` e um novo envio para a loja. O `eas update` (OTA) só leva JS. Com um `runtimeVersion` diferente de `{ "policy": "fingerprint" }`, um OTA pode chegar a um binário sem o módulo nativo. Nesse caso o vidro vira uma `View` comum.
5. **Versões alinhadas:** rode `npx expo install --check` e corrija o que ele apontar.
6. **Validação em dev build ou TestFlight.** O Expo Go é compilado pela Expo com o Xcode mais recente, então mostra o vidro mesmo quando o seu binário não mostra.
7. **Aparelho de teste:** iOS 26+ com *Ajustes › Acessibilidade › Tela e Tamanho do Texto › Reduzir Transparência* desligado. Com essa opção ligada, a barra fica opaca de propósito, e o app respeita isso. No iOS 26.1+, o modo "Tingido" em *Ajustes › Tela e Brilho › Liquid Glass* também deixa o vidro mais opaco.

**Pronto quando:** os sete itens foram conferidos um a um, e o binário de produção foi gerado de novo com Xcode 26+ (não por OTA).

## Passo 5: Verificação

Rode um build de release (`npx expo run:ios --configuration Release` ou um build EAS de preview) em dois simuladores, um com iOS 26+ e outro com iOS 18. Role uma lista colorida por trás da barra e tire uma captura em cada um:

- **iOS 26+:** a barra é uma pílula flutuante que distorce e reflete o que passa por baixo. Com `minimizeBehavior="onScrollDown"`, ela encolhe ao rolar para baixo.
- **iOS 18:** a barra fica fosca com conteúdo por trás e transparente no fim da rolagem.
- **Android:** a barra é Material, sem vidro. Esse é o comportamento certo.

**Pronto quando:** as duas capturas de iOS mostram o conteúdo desfocado através da barra, e o `check-glass.mjs` termina sem ❌.
