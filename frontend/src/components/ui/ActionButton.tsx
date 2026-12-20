import React from "react";

/**
 * Single source of truth for row action buttons (view / edit / print / delete)
 * so every page uses the same icon, shape and colour:
 *   view  -> Eye      primary
 *   edit  -> Edit     primary
 *   print -> Printer  secondary
 *   delete-> Trash2   rose
 * Icons are always `w-4 h-4`. Use `className={ACTION_BTN.edit}` on a <button>
 * or the <ActionButton> component below.
 */
const BASE =
  "crm-action-button inline-flex items-center justify-center p-2 rounded-xl text-white shadow-sm hover:scale-110 transition-transform duration-200 disabled:opacity-50 disabled:hover:scale-100";

export const ACTION_BTN = {
  view: `${BASE} bg-primary`,
  edit: `${BASE} bg-primary`,
  print: `${BASE} bg-secondary`,
  download: `${BASE} bg-secondary`,
  delete: `${BASE} bg-rose-600`,
  whatsapp: `${BASE} bg-[#25D366]`,
} as const;

export type ActionVariant = keyof typeof ACTION_BTN;

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant: ActionVariant;
}

export const ActionButton: React.FC<Props> = ({
  variant,
  className = "",
  type = "button",
  ...rest
}) => (
  <button
    type={type}
    className={`${ACTION_BTN[variant]} ${className}`.trim()}
    {...rest}
  />
);

export default ActionButton;
