export interface CommonInputProps<T = string> {
  value: T;
  onChange: (newValue: T) => void;
  name?: string;
  placeholder?: string;
}

export const SIGNED_NUMBER_REGEX = /^-?\d+\.?\d*$/;
