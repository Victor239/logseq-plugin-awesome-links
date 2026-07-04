import { LSPluginBaseInfo } from '@logseq/libs/dist/LSPlugin.user';
import { toggleConfirmHyperlinkFeature } from '../modules/confirmHyperlink/confirmHyperlink';
import { toggleCopyCodeFeature, toggleCopyCodeInlineFeature, refreshInlineAlways, refreshBlockPosition } from '../modules/copyCode/copyCode';
import { toggleCopyBlockRefFeature, toggleCopyUrlFeature } from '../modules/copyUrl/copyUrl';
import { toggleFaviconsFeature, toggleInheritExtColor } from '../modules/favIcons/favIcons';
import { globals } from '../modules/globals';
import { toggleIconFontFeature } from '../modules/iconFont/iconFont';
import { toggleIconsFeature } from '../modules/pageIcons/pageIcons';

import { objectDiff, settingsTextToPropsObj } from '../modules/utils';

import './settings.css';
import { settingsConfig } from './settingsConfig';

// Declared defaults from the schema, keyed by setting key (headings carry no value).
const settingsDefaults: Record<string, unknown> = Object.fromEntries(
    settingsConfig
        .filter((s) => s.type !== 'heading')
        .map((s) => [s.key, s.default])
);

// Logseq doesn't write a newly added schema key's default into logseq.settings
// synchronously on the load that first registers it — the default is persisted
// asynchronously. Until the next launch, reading that key yields undefined and any
// feature gated on it stays off (an in-place plugin reload hits the same race).
// Backfilling the declared defaults here keeps features behaving on first load and
// after every reload, instead of only after a full restart.
const withDefaults = (settings?: Record<string, unknown>): Record<string, unknown> => {
    const merged: Record<string, unknown> = { ...settingsDefaults };
    if (settings) {
        for (const key of Object.keys(settings)) {
            if (settings[key] !== undefined) {
                merged[key] = settings[key];
            }
        }
    }
    return merged;
}

export const settingsLoad = () => {
    logseq.useSettingsSchema(settingsConfig);
    globals.pluginConfig = withDefaults(logseq.settings);

    logseq.onSettingsChanged((settings, oldSettings) => {
        onSettingsChangedCallback(settings, oldSettings);
    });
 }

const onSettingsChangedCallback = (settings: LSPluginBaseInfo['settings'], oldSettings: LSPluginBaseInfo['settings']) => {
    globals.defaultPageProps = settingsTextToPropsObj(globals.pluginConfig.defaultPageProps);
    globals.defaultJournalProps = settingsTextToPropsObj(globals.pluginConfig.defaultJournalProps);

    globals.pluginConfig = withDefaults(settings);
    // Diff the raw settings (not the default-backfilled config) so backfilled keys
    // aren't mistaken for user changes and don't trigger spurious feature toggles.
    const settingsDiff = objectDiff({ ...oldSettings }, { ...settings })
    if (settingsDiff.includes('faviconsEnabled')) {
        toggleFaviconsFeature();
    }
    if (settingsDiff.includes('inheritExtColor')) {
        toggleInheritExtColor();
    }
    if (settingsDiff.includes('copyUrlEnabled')) {
        toggleCopyUrlFeature();
    }
    if (settingsDiff.includes('copyBlockRefEnabled')) {
        toggleCopyBlockRefFeature();
    }
    if (settingsDiff.includes('confirmHyperlinkEnabled')) {
        toggleConfirmHyperlinkFeature();
    }
    if (settingsDiff.includes('copyCodeEnabled')) {
        toggleCopyCodeFeature();
    }
    if (settingsDiff.includes('copyCodeButtonTop') || settingsDiff.includes('copyCodeButtonRight')) {
        refreshBlockPosition();
    }
    if (settingsDiff.includes('copyCodeInlineEnabled')) {
        toggleCopyCodeInlineFeature();
    }
    if (settingsDiff.includes('copyCodeInlineAlwaysShow')) {
        refreshInlineAlways();
    }
    if (settingsDiff.includes('pageIconsEnabled') || settingsDiff.includes('inheritFromHierarchy') || settingsDiff.includes('defaultJournalProps') || settingsDiff.includes('fixLowContrast')) {
        toggleIconsFeature();
    }
    if (settingsDiff.includes('iconFont')) {
        toggleIconFontFeature();
    }
}
