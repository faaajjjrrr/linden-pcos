import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export async function exportDoctorPdf(
  html: string,
  filename: string,
): Promise<void> {
  if (Platform.OS === 'web') {
    const win = window.open('', '_blank', 'width=880,height=980');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 250);
      return;
    }
    // Fallback download as printable HTML if popup blocked
    await shareTextFile(html, filename.replace(/\.pdf$/i, '.html'), 'text/html');
    return;
  }

  const { uri } = await Print.printToFileAsync({
    html,
    base64: false,
  });

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share Doctor Visit Summary',
      UTI: 'com.adobe.pdf',
    });
  } else {
    await Print.printAsync({ html });
  }
}

export async function shareTextFile(
  content: string,
  filename: string,
  mimeType: string,
): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const file = new File(Paths.cache, filename);
  if (file.exists) {
    file.delete();
  }
  file.create();
  await file.write(content);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType,
      dialogTitle: `Export ${filename}`,
    });
  }
}

export async function pickTextBackupFile(): Promise<{ name: string; content: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }
  const asset = result.assets[0];
  if (Platform.OS === 'web' && asset.file) {
    const content = await asset.file.text();
    return { name: asset.name, content };
  }
  const file = new File(asset.uri);
  const content = await file.text();
  return { name: asset.name, content };
}

export async function pickLabReportFile(
  source: 'image' | 'pdf',
): Promise<{ name: string; mimeType: string; base64: string } | null> {
  if (source === 'image') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted && Platform.OS !== 'web') {
      throw new Error('Photo library permission is required to pick a lab image.');
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      base64: true,
      quality: 0.85,
    });
    if (res.canceled || !res.assets || res.assets.length === 0) return null;
    const asset = res.assets[0];
    if (!asset.base64) {
      throw new Error('Could not read base64 image data from this photo.');
    }
    return {
      name: asset.fileName || 'lab-photo.jpg',
      mimeType: asset.mimeType || 'image/jpeg',
      base64: asset.base64,
    };
  }

  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets || res.assets.length === 0) return null;
  const asset = res.assets[0];
  const mimeType = asset.mimeType || 'application/pdf';

  if (Platform.OS === 'web' && asset.file) {
    const buf = await asset.file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return { name: asset.name, mimeType, base64: btoa(binary) };
  }

  const file = new File(asset.uri);
  const base64 = await file.base64();
  return { name: asset.name, mimeType, base64 };
}
