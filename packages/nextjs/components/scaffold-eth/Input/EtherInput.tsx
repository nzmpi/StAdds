import { CommonInputProps, InputBase, SIGNED_NUMBER_REGEX } from "~~/components/scaffold-eth";

/**
 * Input for ETH amount
 */
export const EtherInput = ({ value, name, placeholder, onChange }: CommonInputProps) => (
  <InputBase
    name={name}
    value={value}
    placeholder={placeholder}
    onChange={newValue => {
      if (!newValue || SIGNED_NUMBER_REGEX.test(newValue)) onChange(newValue);
    }}
    prefix={<span className="pl-4 -mr-2 text-accent self-center">Ξ</span>}
  />
);
