import React from 'react';
import { createPortal } from 'react-dom';
import { Modal, StyleSheet, View } from 'react-native';
import { COLORS } from '../theme/tokens';
import { usePhoneFrameInsets, usePhoneOverlayElement } from './PhoneFrame';

export interface AppModalProps {
  visible: boolean;
  transparent?: boolean;
  animationType?: 'none' | 'slide' | 'fade';
  onRequestClose?: () => void;
  children: React.ReactNode;
}

/**
 * Web implementation:
 * - Inside the desktop iPhone 18 Pro Max frame, portals cleanly into the
 *   clipped glass screen container (never spilling over the titanium bezel).
 * - In full-width or mobile web, falls back to standard <Modal>.
 */
export function AppModal({
  visible,
  transparent = false,
  animationType = 'slide',
  onRequestClose,
  children,
}: AppModalProps) {
  const { inFrame, top, bottom } = usePhoneFrameInsets();
  const hostEl = usePhoneOverlayElement();

  if (inFrame && hostEl) {
    if (!visible) return null;
    return createPortal(
      <View
        style={[
          styles.overlay,
          !transparent && {
            backgroundColor: COLORS.canvas,
            paddingTop: top,
            paddingBottom: bottom,
          },
        ]}
      >
        {children}
      </View>,
      hostEl,
    );
  }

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

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 60,
    pointerEvents: 'auto',
  },
});
