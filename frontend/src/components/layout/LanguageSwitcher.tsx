import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();

  const change = (lng: 'lt' | 'en') => {
    void i18n.changeLanguage(lng);
    try {
      localStorage.setItem('lang', lng);
    } catch {
      // Storage may be unavailable (e.g. private mode); ignore.
    }
  };

  const current = i18n.resolvedLanguage ?? i18n.language ?? 'lt';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={t('app.language')}>
          <Languages className="h-4 w-4" />
          <span className="ml-2 text-xs uppercase">{current.slice(0, 2)}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t('app.language')}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => change('lt')}>{t('app.languageLt')}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => change('en')}>{t('app.languageEn')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
