import {useState} from 'react';
import {View} from 'react-native';
import {useLanguage} from './language';
import {read} from './storage';
import {Button, common, T} from './ui';

// Earlier builds kept both kinds of draft on this device, without delivering them.
function readDrafts(): unknown[] {
  let saved;
  try { saved = read('specialist-requests-v1'); } catch { return []; }
  if (!saved) return [];
  try {
    const value = JSON.parse(saved);
    if (Array.isArray(value)) return value;
  } catch { /* Keep the original data even if this version can't read it. */ }
  return [null];
}

export function UnsentDrafts() {
  const zh = useLanguage() === 'zh';
  const [drafts] = useState(readDrafts);
  const [open, setOpen] = useState(false);
  if (!drafts.length) return null;
  return <View style={common.stack}>
    <Button mode="plain" onPress={() => setOpen(!open)}>{open
      ? zh ? '收起未发送的草稿' : 'Hide unsent drafts'
      : zh ? '未发送的草稿' : 'Unsent drafts'}</Button>
    {open && <>
      <T raw kind="small">{zh ? '草稿只保存在本机，未发送给任何人。' : 'These drafts stayed on this device. No one received them.'}</T>
      {drafts.map((draft, index) => {
        if (!draft || typeof draft !== 'object' || !('details' in draft) || typeof draft.details !== 'string')
          return <T key={index} raw>{zh ? '无法读取这份未发送的草稿。' : 'Couldn’t read this unsent draft.'}</T>;
        return <View key={index} style={common.stack}>
          <T raw kind="label">{'kind' in draft && draft.kind === 'feedback'
            ? zh ? '反馈' : 'Feedback' : zh ? '行程咨询' : 'Trip question'}</T>
          {'route' in draft && typeof draft.route === 'string' && !!draft.route && <T raw selectable>{draft.route}</T>}
          <T raw selectable>{draft.details}</T>
          {'email' in draft && typeof draft.email === 'string' && !!draft.email && <T raw selectable kind="small">{draft.email}</T>}
        </View>;
      })}
    </>}
  </View>;
}
