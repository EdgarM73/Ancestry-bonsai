export function PortraitSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="checkbox-label portrait-switch">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      Porträts
    </label>
  )
}
