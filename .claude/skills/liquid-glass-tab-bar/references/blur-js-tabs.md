# Caminho B: JS tabs + expo-blur

Neste caminho, a barra é desenhada em JS, com um `BlurView` (`UIVisualEffectView`) de fundo. Ela tem o material fosco do iOS 18 em todas as versões. No iOS 26 ela continua fosca, sem virar Liquid Glass. Para ter vidro numa barra própria, use um `GlassSurface` como fundo ([glass-view.md](glass-view.md)).

    npx expo install expo-blur

```tsx
// app/(tabs)/_layout.tsx
import { Tabs } from 'expo-router/js-tabs'; // SDK 54: import { Tabs } from 'expo-router'
import { BlurView } from 'expo-blur';
import { Platform, StyleSheet } from 'react-native';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarStyle: Platform.select({
          ios: { position: 'absolute', backgroundColor: 'transparent', borderTopWidth: 0 },
          default: {},
        }),
        tabBarBackground: () =>
          Platform.OS === 'ios' ? (
            <BlurView tint="systemChromeMaterial" intensity={100} style={StyleSheet.absoluteFill} />
          ) : null,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início' }} />
      <Tabs.Screen name="agenda" options={{ title: 'Agenda' }} />
    </Tabs>
  );
}
```

Cada tela compensa a altura da barra no conteúdo do scroll:

```tsx
import { useBottomTabBarHeight } from 'expo-router/js-tabs'; // SDK 54: '@react-navigation/bottom-tabs'

const tabBarHeight = useBottomTabBarHeight();
<FlatList contentContainerStyle={{ paddingBottom: tabBarHeight }} /* ... */ />
```

## Regras

- `position: 'absolute'` faz a tela continuar por baixo da barra (condição 2). Sem isso, o blur desfoca um fundo vazio, e a barra parece cinza chapada.
- O fundo da barra é `'transparent'`. Uma cor sólida em `tabBarStyle.backgroundColor` cobre o blur.
- `tint="systemChromeMaterial"` com `intensity={100}` reproduz o material da `UITabBar` nativa e acompanha o modo claro/escuro. `light`, `dark` e `extraLight` ficam fixos num tema só.
- Para bordas arredondadas, ponha `borderRadius` e `overflow: 'hidden'` no `tabBarStyle`.
- O `paddingBottom` vai em `contentContainerStyle` (dentro do scroll). No container da tela, ele cortaria o conteúdo antes da barra.
- No Android, o padrão é uma barra sólida, como no exemplo. O `BlurView` só desfoca no Android com um `BlurTargetView` em volta do conteúdo, `blurTarget={ref}` e `blurMethod="dimezisBlurViewSdk31Plus"`. Numa tab bar, o conteúdo fica em outra árvore, então esse blur raramente compensa.
