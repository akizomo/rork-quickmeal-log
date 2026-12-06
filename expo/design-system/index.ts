/**
 * Design System — public entry point.
 *
 * 画面/機能コードからは原則このエントリだけを参照する。
 *   import { Button, Card, useTheme } from '@/design-system';
 */

// Theme (hooks / provider)
export { ThemeProvider, useTheme, lightTheme, darkTheme } from './theme';
export type { Theme } from './theme';

// Components
export {
  Button,
  Icon,
  IconButton,
  Card,
  Heading,
  Numeric,
  Body,
  Label,
  Caption,
  Overline,
  NumberField,
  SelectCard,
  Switch,
  Chip,
  CountChip,
  HeadlineMorph,
  CountRow,
  Badge,
  BottomSheet,
  SheetScreen,
  formSheetOptions,
  TallSheetScreen,
  tallSheetOptions,
  Dialog,
  Callout,
  Spotlight,
  Toast,
  MacroChip,
  MacroCard,
  MealLogCard,
  SegmentedControl,
  Tabs,
  SettingsSectionLabel,
  SettingsListCard,
  SettingsLinkRow,
  SettingsDivider,
} from './components';
export type {
  ButtonProps,
  IconProps,
  IconName,
  IconButtonProps,
  IconButtonSize,
  IconButtonVariant,
  IconButtonTone,
  CardProps,
  HeadingProps,
  NumericProps,
  BodyProps,
  LabelProps,
  CaptionProps,
  OverlineProps,
  NumberFieldProps,
  SelectCardProps,
  SwitchProps,
  ChipProps,
  CountChipProps,
  HeadlineMorphProps,
  HeadlineMorphItem,
  CountRowProps,
  ChipSize,
  BadgeProps,
  BadgeTone,
  BadgeSize,
  BottomSheetProps,
  BottomSheetAction,
  SheetScreenProps,
  SheetScreenAction,
  TallSheetScreenProps,
  DialogProps,
  DialogAction,
  CalloutProps,
  CalloutArrowAlign,
  SpotlightProps,
  SpotlightRect,
  ToastProps,
  ToastAction,
  MacroChipProps,
  MacroChipKind,
  MacroChipSize,
  MacroCardProps,
  MealLogCardProps,
  MealLogCardHeaderProps,
  MealLogCardBodyProps,
  SegmentedControlProps,
  TabsProps,
} from './components';

// Tokens (エスケープハッチ — 原則 useTheme 経由で取得する)
export * as tokens from './tokens/primitives';
export { fontScale } from './tokens/primitives/typography';
export type { SemanticColors } from './tokens/semantic';
export type {
  ButtonTokens,
  ButtonVariant,
  ButtonSize,
  CardTokens,
  CardVariant,
} from './tokens/components';
