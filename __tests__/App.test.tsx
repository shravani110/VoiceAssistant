/**
 * @format
 */

import React from 'react';
import {PermissionsAndroid} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('@react-native-voice/voice', () => ({
  __esModule: true,
  default: {
    start: jest.fn(),
    stop: jest.fn(),
    cancel: jest.fn(),
    destroy: jest.fn(),
    removeAllListeners: jest.fn(),
    isAvailable: jest.fn().mockResolvedValue(1),
    getSpeechRecognitionServices: jest
      .fn()
      .mockResolvedValue(['com.google.android.googlequicksearchbox']),
    onSpeechStart: null,
    onSpeechRecognized: null,
    onSpeechEnd: null,
    onSpeechError: null,
    onSpeechResults: null,
    onSpeechPartialResults: null,
  },
}));

jest.mock('react-native-tts', () => ({
  __esModule: true,
  default: {
    setDefaultLanguage: jest.fn(),
    setDefaultRate: jest.fn(),
    setDefaultPitch: jest.fn(),
    addEventListener: jest.fn(() => ({remove: jest.fn()})),
    speak: jest.fn(),
    stop: jest.fn(),
  },
}));

import App from '../App';

beforeEach(() => {
  jest
    .spyOn(PermissionsAndroid, 'request')
    .mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('renders correctly', async () => {
  await ReactTestRenderer.act(async () => {
    ReactTestRenderer.create(<App />);
  });
});
