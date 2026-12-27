import React from 'react';
import { Modal } from 'react-native';

export interface AppModalProps {
  visible: boolean;
  transparent?: boolean;
  animationType?: 'none' | 'slide' | 'fade';
  onRequestClose?: () => void;
  children: React.ReactNode;
}

/**
 * Native iOS / Android implementation: renders standard React Native <Modal>.
 */
export function AppModal({
  visible,
  transparent = false,
  animationType = 'slide',
  onRequestClose,
  children,
}: AppModalProps) {
  return (
    <Modal
      visible={visible}
      transparent={transparent}
      animationType={animationType}
      onRequestClose={onRequestClose}
    >
      {children}
    </Modal>
  );
}
