import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useAuth } from '../context/AuthContext';
import { updatePreferences } from '../services/preferences';

export function SeekerWelcomeModal() {
  const { user, ready, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!ready || !user) return;
    if (searchParams.get('welcome') !== '1') return;

    const prefs = user.preferences ?? {};
    const intent = prefs.intent;
    const seen = prefs.onboarding?.seekerWelcomeSeen;

    const next = new URLSearchParams(searchParams);
    next.delete('welcome');
    setSearchParams(next, { replace: true });

    if (intent === 'owner' || seen) return;
    setOpen(true);
  }, [ready, user, searchParams, setSearchParams]);

  async function dismiss() {
    setOpen(false);
    try {
      await updatePreferences({ seekerWelcomeSeen: true });
      await refreshUser();
    } catch {
      /* still close */
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => void dismiss()}
      title="Welcome to Kivah"
      footer={
        <Button variant="primary" type="button" onClick={() => void dismiss()}>
          Got it
        </Button>
      }
    >
      <div className="space-y-4 text-sm text-slate-300">
        <p>Here is how to find your next place:</p>
        <ol className="list-inside list-decimal space-y-2 text-slate-400">
          <li>
            <span className="font-medium text-slate-200">Browse listings</span> — use filters (category, rent,
            location) to narrow results.
          </li>
          <li>
            <span className="font-medium text-slate-200">Unlock contacts</span> — spend tokens to reveal owner or agent
            phone and email on a listing.
          </li>
          <li>
            <span className="font-medium text-slate-200">Request a viewing</span> — after unlocking, propose a date;
            the contact can confirm or suggest another time.
          </li>
        </ol>
        <p className="text-xs text-slate-500">Buy tokens anytime from the Tokens page in the app menu.</p>
      </div>
    </Modal>
  );
}
