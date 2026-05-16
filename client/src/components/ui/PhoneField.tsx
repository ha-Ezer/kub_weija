import type { Country } from 'react-phone-number-input';
import PhoneInput, { isValidPhoneNumber } from 'react-phone-number-input';
import 'react-phone-number-input/style.css';

export { isValidPhoneNumber };

const inputClass =
  'w-full min-w-0 rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 placeholder:text-slate-600 focus:border-cyan-500/50 focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50';

type Props = {
  label: string;
  id?: string;
  /** Stored value: E.164 when complete, or empty string. */
  value: string;
  onChange: (value: string) => void;
  /** Default flag / dial code when `value` has no country code yet. */
  defaultCountry?: Country;
  disabled?: boolean;
  required?: boolean;
};

export function PhoneField({ label, id, value, onChange, defaultCountry = 'GH', disabled, required }: Props) {
  const fid = id ?? 'phone';
  return (
    <label className="phone-field block space-y-1.5">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</span>
      <PhoneInput
        id={fid}
        international
        countryCallingCodeEditable={false}
        defaultCountry={defaultCountry}
        value={value || undefined}
        onChange={(v) => onChange(v ?? '')}
        disabled={disabled}
        required={required}
        autoComplete="tel"
        numberInputProps={{
          className: inputClass,
        }}
      />
    </label>
  );
}
