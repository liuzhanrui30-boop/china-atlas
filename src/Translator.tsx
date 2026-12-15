import { useEffect, useRef, useState } from 'react';
import { Linking,TextInput, View,ScrollView } from 'react-native';
import { Button, Chip, common, palette, Panel, T } from './ui';
import { useTranslate } from './language';
import { phrases } from './phrases';
import { webPreview } from './preview';

export function Translator() {
  const [language,pick]=useState('en');
  const [reverse, setReverse] = useState(false);
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const t = useTranslate();
  const from=reverse?'zh-CN':language,to=reverse?language:'zh-CN';
  useEffect(() => () => pending.current?.abort(), []);
  function reset() {
    setConfirm(false);
    pending.current?.abort();
    pending.current = null;
    setBusy(false); setOutput(''); setError('');
  }
  async function translate() {
    const query = input.trim();
    const pair = Object.values(phrases).flat().find(item => item[reverse ? 1 : 0].toLowerCase() === query.toLowerCase());
    if (language==='en' && pair) { setOutput(pair[reverse ? 0 : 1]); return; }
    if (!confirm) { setConfirm(true); return; }
    setConfirm(false);
    const encoded = encodeURIComponent(query.toWellFormed ? query.toWellFormed() : query);
    if (encoded.replace(/%[0-9A-F]{2}/g, 'x').length > 500) { setError('Please translate a shorter sentence.'); return; }
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setError('');
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = webPreview && language==='en' ? await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Atlas-Preview': '1' },
        body: JSON.stringify({ query, reverse }),
        signal: controller.signal,
      }) : await fetch('https://api.mymemory.translated.net/get?q=' + encoded + '&langpair=' + encodeURIComponent(from+'|'+to), { signal: controller.signal });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (Number(data.responseStatus) !== 200 || data.quotaFinished || typeof data.responseData?.translatedText !== 'string' || !data.responseData.translatedText.trim()) throw Error();
      if (pending.current === controller) setOutput(data.responseData.translatedText);
    } catch {
      if (pending.current === controller) setError('Online translation is unavailable. Use the offline phrases below.');
    } finally {
      clearTimeout(timeout);
      if (pending.current === controller) { setBusy(false); pending.current = null; }
    }
  }
  return <Panel>
    <ScrollView horizontal contentContainerStyle={common.row}>{Object.entries({en:'English',es:'Español',fr:'Français',de:'Deutsch',ja:'日本語',ko:'한국어',it:'Italiano',pt:'Português',ru:'Русский',th:'ไทย',ar:'العربية'}).map(([id,label])=><Chip key={id} selected={language===id} label={label} onPress={()=>{reset();pick(id);setInput('')}}/>)}</ScrollView>
    <View style={common.wrap}>{[language.toUpperCase()+' → 中文','中文 → '+language.toUpperCase()].map((label, i) => <Chip key={label} label={label} selected={reverse === !!i} onPress={() => { reset(); setReverse(!!i); setInput(''); }} />)}</View>
    <TextInput accessibilityLabel={t('Text to translate')} placeholder={t('Text to translate')} placeholderTextColor={palette.muted} multiline value={input} maxLength={500} onChangeText={value => { reset(); setInput(value); }} style={[common.input,{minHeight:68,paddingVertical:10}]} />
    <T kind="small">Saved phrases work offline. For other text, Translate sends your sentence to MyMemory.</T>
    {confirm && <T kind="small">Not in the offline phrasebook. Send only this text to MyMemory? Do not send private details.</T>}
    <View style={common.wrap}>
      <Button disabled={busy || !input.trim()} onPress={translate} icon="translate">{busy ? 'Translating…' : confirm ? 'Send to MyMemory' : 'Translate'}</Button>
      {confirm && <Button mode="plain" onPress={reset}>Cancel</Button>}
    </View>
    {!!error && <T kind="small">{error}</T>}
    {!!error && <Button mode="soft" icon="external" onPress={()=>void Linking.openURL('https://translate.google.com/?sl='+from+'&tl='+to+'&text='+encodeURIComponent(input)+'&op=translate').catch(()=>setError('Unable to open translation.'))}>Send to Google Translate</Button>}
    {!!output && <T selectable raw kind="heading">{output}</T>}
  </Panel>;
}
