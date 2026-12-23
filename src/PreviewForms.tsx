import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { TextInput, View } from 'react-native';
import { cities } from './catalog';
import { useTranslate } from './language';
import type { Trip } from './planner';
import { Button, common, palette, Sheet, T } from './ui';
import { read, write } from './storage';
import { webPreview } from './preview';
import { tripRoute } from './planner';

export function PreviewForm({ kind, trip, onClose }: { kind: 'feedback' | 'planning'; trip?: Trip; onClose: () => void }) {
  const t = useTranslate();
  const [details, setDetails] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [local, setLocal] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const planning = kind === 'planning';
  const route = planning && trip ? trip.preferences.start + ' · ' + tripRoute(trip.preferences).map(city => cities[city].name).join(' → ') : '';
  const valid = details.trim().length >= 5 && ((!email.trim() && !planning) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));
  useEffect(() => () => pending.current?.abort(), []);

  async function submit() {
    if (!valid || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError(false);
    const timeout = setTimeout(() => controller.abort(), 12000);
    const payload = { kind, details: details.trim(), email: email.trim(), route };
    function saveLocally() {
      const key = 'specialist-requests-v1';
      const id = 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      const stored: unknown = JSON.parse(read(key) ?? '[]');
      write(key, JSON.stringify([...(Array.isArray(stored) ? stored : []), { ...payload, id, createdAt: new Date().toISOString() }]));
      setLocal(true);
      setReceipt(id);
    }
    try {
      if (Platform.OS !== 'web') { saveLocally(); return; }
      const response = await fetch('/api/preview-inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Atlas-Preview': '1' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (planning && !webPreview && ([404, 405, 501].includes(response.status) ||
          (response.ok && !response.headers.get('content-type')?.includes('application/json')))) {
        saveLocally();
        return;
      }
      if (!response.ok) throw new Error('Submission failed');
      const result = await response.json();
      if (typeof result.id !== 'string') throw new Error('Invalid receipt');
      setReceipt(result.id);
    } catch (failure) {
      if (planning && !webPreview && failure instanceof TypeError && !controller.signal.aborted) {
        try { saveLocally(); } catch { setError(true); }
      } else if (pending.current === controller) setError(true);
    } finally {
      clearTimeout(timeout);
      pending.current = null;
      setBusy(false);
    }
  }

  const bodyLabel = planning ? 'What would you like help with?' : 'What worked or got in your way?';
  const emailLabel = planning ? 'Email for a reply' : 'Email for a reply (optional)';
  return <Sheet title={planning ? 'Request tailored help' : 'Send beta feedback'} onClose={onClose}>
    {receipt ? <>
      <T kind="card">{local ? 'Request saved on this device' : planning ? 'Request received' : 'Feedback received'}</T>
      {local ? <T>The inbox is unavailable. Keep this receipt for your records. Open an invitation link to send a request to the team.</T>
        : planning && <T>The team can reply by email. Your request does not create a booking or charge.</T>}
      <T raw selectable kind="small">{receipt}</T>
      <Button onPress={onClose}>Done</Button>
    </> : <>
      {planning && <T>Ask about transport, ticket reservations, or changes to your route. This form sends a request without making a booking.</T>}
      {!!route && <T kind="label">{route}</T>}
      <View style={common.stack}>
        <T kind="label">{bodyLabel}</T>
        <TextInput style={[common.input, { minHeight: 105, paddingVertical: 12 }]} multiline maxLength={2000}
          accessibilityLabel={t(bodyLabel)} value={details} onChangeText={setDetails}
          placeholder={t(planning ? 'Tell us your dates, group size and what you need.' : 'For example, tell us which task was hard to finish.')} />
        <T kind="label">{emailLabel}</T>
        <TextInput style={common.input} accessibilityLabel={t(emailLabel)} keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} maxLength={160} value={email} onChangeText={setEmail} placeholder="you@example.com" />
      </View>
      <T kind="small">{planning ? 'When the inbox is available, your message and email go to the China Atlas operator. Leave out passport numbers and payment details.'
        : 'Your message and any email address go to the China Atlas operator. Leave out passport numbers and payment details.'}</T>
      {error && <T style={{ color: palette.orange }}>Could not send. Your message is still here. Please try again.</T>}
      <Button disabled={!valid || busy} onPress={() => void submit()}>{busy ? 'Sending…' : planning ? 'Send request' : 'Send feedback'}</Button>
    </>}
  </Sheet>;
}
