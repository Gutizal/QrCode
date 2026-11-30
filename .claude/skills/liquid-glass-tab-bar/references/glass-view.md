# Caminho C: expo-glass-effect

O `GlassView` aplica o Liquid Glass (`UIGlassEffect`) a qualquer view: FAB, card ou barra flutuante própria. Ele só existe no iOS 26+. Nos outros sistemas ele vira uma `View` comum e não desenha nada, então todo uso passa por um componente com fallback.

    npx expo install expo-glass-effect expo-blur

```tsx
// components/GlassSurface.tsx
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { BlurView } from 'expo-blur';

const canGlass = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

export function GlassSurface({ style, children, ...rest }: ViewProps) {
  if (canGlass) {
    return (
      <GlassView glassEffectStyle="regular" isInteractive style={style} {...rest}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[style, { overflow: 'hidden' }]} {...rest}>
      <BlurView tint="systemChromeMaterial" intensity={100} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}
```

- `isLiquidGlassAvailable()` diz se o app está rodando com o design Liquid Glass. Ele depende do SDK do build e de `UIDesignRequiresCompatibility`.
- `isGlassEffectAPIAvailable()` protege contra betas do iOS 26 que não têm a API e travam o app.
- Quando o usuário liga "Reduzir Transparência", o sistema deixa o vidro opaco sozinho. Use `AccessibilityInfo.isReduceTransparencyEnabled()` só quando o layout precisar mudar nesse caso.

## Props (SDK 58)

| Prop | Valores |
|---|---|
| `glassEffectStyle` | `'regular'` (padrão), `'clear'`, `'none'`, ou `{ style, animate, animationDuration }` para animar a troca |
| `tintColor` | `ColorValue` (aceita `PlatformColor` e `DynamicColorIOS`): a cor da marca no vidro |
| `isInteractive` | `true` faz o vidro reagir ao toque (padrão `false`) |
| `colorScheme` | `'auto'` (padrão), `'light'`, `'dark'`: use quando o app tem um tema próprio diferente do sistema |

`GlassContainer` envolve vários `GlassView`. Com `spacing`, vidros próximos se fundem, como os botões agrupados do iOS.

## Regras

- Para animar a entrada, troque `glassEffectStyle` de `{ style: 'none' }` para `{ style: 'regular', animate: true }`. Em versões antigas do pacote, um fade de `opacity` deixava o vidro em branco: mantenha o `expo-glass-effect` na versão mais recente do SDK.
- Ponha vidro sobre conteúdo. Para agrupar elementos de vidro, use um `GlassContainer` em vez de pôr um vidro sobre outro.
- O vidro ganha cor com o conteúdo de trás. A condição 2 (conteúdo por baixo) vale aqui também.
- Uma barra custom com `GlassSurface` de fundo continua sendo uma barra JS. Siga também as regras de [blur-js-tabs.md](blur-js-tabs.md) (`position: 'absolute'`, fundo transparente, padding no scroll).
