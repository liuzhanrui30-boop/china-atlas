import { useEffect, useRef, useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { useTranslate } from './language';
import { webPreview } from './sharing';
import { Button, common, palette, Sheet, T } from './ui';

// Only the invitation preview has a same-origin inbox. A draft on a device
// is never proof of delivery.
export function PreviewForm({ onClose }: { onClose: () => void }) {
  const t = useTranslate();
  const [details, setDetails] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [receipt, setReceipt] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  if (Platform.OS !== 'web' || !webPreview) return null;
  const valid = details.trim().length >= 5 && (!email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));

  async function submit() {
    if (!valid || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError(false);
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch('/api/preview-inbox', {
        method: 'POST', referrerPolicy: 'no-referrer', redirect: 'error', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Atlas-Preview': '1' },
        body: JSON.stringify({kind:'feedback',details:details.trim(),email:email.trim()}),
        signal: controller.signal,
      });
      if (response.status !== 201) throw Error('Submission failed');
      const result = await response.json();
      if (typeof result?.id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(result.id)) throw Error('Invalid receipt');
      if (!controller.signal.aborted) setReceipt(result.id);
    } catch {
      setError(true);
    } finally {
      clearTimeout(timeout);
      pending.current = null;
      setBusy(false);
    }
  }

  const bodyLabel = 'What worked or got in your way?';
  const emailLabel = 'Email for a reply (optional)';
  return <Sheet title="Send beta feedback" onClose={onClose}>
    {receipt ? <>
      <T kind="card">Feedback received</T>
      <T raw selectable kind="small">{receipt}</T>
      <Button onPress={onClose}>Done</Button>
    </> : <>
      <View style={common.stack}>
        <T kind="label">{bodyLabel}</T>
        <TextInput style={[common.input, { minHeight: 105, paddingVertical: 12 }]} multiline maxLength={2000}
          editable={!busy} accessibilityLabel={t(bodyLabel)} value={details} onChangeText={setDetails}
          placeholder={t('For example, tell us which task was hard to finish.')} />
        <T kind="label">{emailLabel}</T>
        <TextInput style={common.input} editable={!busy} accessibilityLabel={t(emailLabel)} keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} maxLength={160} value={email} onChangeText={setEmail} placeholder="you@example.com" />
      </View>
      <T kind="small">Your message and any email address go to the China Atlas operator. Leave out passport numbers and payment details.</T>
      {error && <T style={{ color: palette.orange }}>Could not send. Your message is still here. Please try again.</T>}
      <Button disabled={!valid || busy} onPress={() => void submit()}>{busy ? 'Sending…' : 'Send feedback'}</Button>
    </>}
  </Sheet>;
}
