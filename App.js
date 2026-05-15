import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Voice from '@react-native-voice/voice';
import Tts from 'react-native-tts';

const androidVoiceOptions = {
  EXTRA_LANGUAGE_MODEL: 'LANGUAGE_MODEL_FREE_FORM',
  EXTRA_MAX_RESULTS: 5,
  EXTRA_PARTIAL_RESULTS: true,
  REQUEST_PERMISSIONS_AUTO: false,
};

const visualizerHeights = [14, 28, 42, 58, 42, 28, 14];

const requestMicrophonePermission = async () => {
  if (Platform.OS !== 'android') {
    return true;
  }

  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Microphone Permission',
        message:
          'Voice Assistant needs access to your microphone to listen to your voice commands.',
        buttonNeutral: 'Ask Me Later',
        buttonNegative: 'Cancel',
        buttonPositive: 'OK',
      },
    );

    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch (error) {
    console.warn(error);
    return false;
  }
};

const buildAssistantReply = input => {
  const normalizedInput = input.toLowerCase().trim();

  if (!normalizedInput) {
    return 'I did not catch anything yet. Try asking a short question.';
  }

  if (normalizedInput.includes('weather')) {
    return 'I cannot fetch live weather yet, but I can help once weather data is connected. For now, it sounds like you want a weather update.';
  }

  if (normalizedInput.includes('time')) {
    return `The current time on your device is ${new Date().toLocaleTimeString()}.`;
  }

  if (
    normalizedInput.includes('hello') ||
    normalizedInput.includes('hi') ||
    normalizedInput.includes('hey')
  ) {
    return 'Hello. I am ready to listen and reply. Ask me anything you want to test.';
  }

  if (normalizedInput.includes('name')) {
    return 'I am your voice assistant. You can speak to me with the mic button and replay my answer with the sound button.';
  }

  if (
    normalizedInput.includes('stop') ||
    normalizedInput.includes('silent') ||
    normalizedInput.includes('quiet')
  ) {
    return 'You can stop playback at any time with the stop button in the bottom dock.';
  }

  return `You said: "${input}". I heard you clearly, and the speech pipeline is working. Tap the sound button if you want me to read this reply aloud.`;
};

function Visualizer({active}) {
  return (
    <View style={styles.visualizerWrap}>
      {visualizerHeights.map((height, index) => (
        <View
          key={index}
          style={[
            styles.visualizerBar,
            {height},
            active ? styles.visualizerBarActive : styles.visualizerBarIdle,
          ]}
        />
      ))}
    </View>
  );
}

function DockButton({label, onPress, disabled, primary = false}) {
  return (
    <TouchableOpacity
      style={[
        styles.dockButton,
        primary && styles.dockButtonPrimary,
        disabled && styles.dockButtonDisabled,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}>
      <Text
        style={[
          styles.dockButtonLabel,
          primary && styles.dockButtonLabelPrimary,
        ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export default function App() {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState(null);
  const [speechServices, setSpeechServices] = useState([]);
  const [userText, setUserText] = useState('');
  const [assistantText, setAssistantText] = useState('');
  const [statusMessage, setStatusMessage] = useState(
    'Checking microphone and speech services...',
  );
  const ttsListenersRef = useRef([]);
  const listenStartTimeoutRef = useRef(null);
  const hasCapturedSpeechRef = useRef(false);

  const clearListenStartTimeout = useCallback(() => {
    if (listenStartTimeoutRef.current) {
      clearTimeout(listenStartTimeoutRef.current);
      listenStartTimeoutRef.current = null;
    }
  }, []);

  const refreshSpeechStatus = useCallback(async () => {
    try {
      const available = Boolean(await Voice.isAvailable());
      let services = [];
      if (Platform.OS === 'android') {
        services = (await Voice.getSpeechRecognitionServices()) || [];
        setSpeechServices(services);
      }

      const resolvedAvailability = available || services.length > 0;
      setSpeechAvailable(resolvedAvailability);
      return resolvedAvailability;
    } catch (error) {
      console.error('Error checking speech availability:', error);
      setSpeechAvailable(false);
      setSpeechServices([]);
      return false;
    }
  }, []);

  const speakAssistantReply = useCallback(async () => {
    if (!assistantText.trim()) {
      setStatusMessage('There is no assistant reply to speak yet.');
      return;
    }

    try {
      setStatusMessage('Speaking response...');
      await Voice.stop().catch(() => {});
      await Tts.stop();
      await Tts.speak(assistantText);
    } catch (error) {
      console.error('Error speaking response:', error);
      setStatusMessage('Could not speak the current reply.');
      Alert.alert('TTS Error', 'Failed to speak the assistant reply.');
    }
  }, [assistantText]);

  const processUserInput = useCallback(async input => {
    if (!input.trim()) {
      return;
    }

    try {
      setIsProcessing(true);
      setStatusMessage('Assistant is thinking...');
      setAssistantText('');

      await new Promise(resolve => {
        setTimeout(resolve, 900);
      });

      const reply = buildAssistantReply(input);
      setAssistantText(reply);
      setStatusMessage('Reply ready. Tap Sound to hear it.');
    } catch (error) {
      console.error('Error processing input:', error);
      setAssistantText('Something went wrong while building the reply.');
      setStatusMessage('Could not process your request.');
      Alert.alert('Error', 'Failed to process your request.');
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const onSpeechStart = useCallback(() => {
    clearListenStartTimeout();
    setIsListening(true);
    setStatusMessage('Listening...');
  }, [clearListenStartTimeout]);

  const onSpeechRecognized = useCallback(() => {
    setStatusMessage('Speech recognized. Finishing capture...');
  }, []);

  const onSpeechEnd = useCallback(() => {
    clearListenStartTimeout();
    setIsListening(false);
    setStatusMessage('Processing speech...');
  }, [clearListenStartTimeout]);

  const onSpeechError = useCallback(error => {
    clearListenStartTimeout();
    const errorCode = error?.error?.code;
    const errorMessage =
      error?.error?.message || 'Speech recognition is unavailable right now.';

    console.error('Speech recognition error:', error);
    setIsListening(false);

    if (errorCode === '6' || errorCode === '7') {
      setStatusMessage('I did not catch that. Please try speaking again.');
      return;
    }

    if (errorCode === '8') {
      setStatusMessage('Speech service is busy. Tap Mic again in a moment.');
      return;
    }

    if (errorCode === '5') {
      if (hasCapturedSpeechRef.current) {
        setStatusMessage('Reply ready. Tap Sound to hear it.');
        return;
      }

      setStatusMessage('The speech session closed early. Tap Mic to try again.');
      return;
    }

    setStatusMessage(errorMessage);
    Alert.alert('Recognition Error', errorMessage);
  }, [clearListenStartTimeout]);

  const onSpeechResults = useCallback(
    async result => {
      const spokenText = result?.value?.[0] || '';

      if (spokenText.trim()) {
        hasCapturedSpeechRef.current = true;
        setUserText(spokenText);
        await processUserInput(spokenText);
      }
    },
    [processUserInput],
  );

  const onSpeechPartialResults = useCallback(result => {
    const partialText = result?.value?.[0];
    if (partialText) {
      hasCapturedSpeechRef.current = true;
      setUserText(partialText);
      setStatusMessage('Listening...');
    }
  }, []);

  const initializeVoiceAndTTS = useCallback(async () => {
    try {
      const permission = await requestMicrophonePermission();
      setPermissionGranted(permission);

      Voice.onSpeechStart = onSpeechStart;
      Voice.onSpeechRecognized = onSpeechRecognized;
      Voice.onSpeechEnd = onSpeechEnd;
      Voice.onSpeechError = onSpeechError;
      Voice.onSpeechResults = onSpeechResults;
      Voice.onSpeechPartialResults = onSpeechPartialResults;

      Tts.setDefaultLanguage('en-US');
      Tts.setDefaultRate(0.5);
      Tts.setDefaultPitch(1.0);
      ttsListenersRef.current = [
        Tts.addEventListener('tts-start', () => {
          setIsSpeaking(true);
          setStatusMessage('Speaking response...');
        }),
        Tts.addEventListener('tts-finish', () => {
          setIsSpeaking(false);
          setStatusMessage('Ready to listen.');
        }),
        Tts.addEventListener('tts-cancel', () => {
          setIsSpeaking(false);
          setStatusMessage('Speech stopped.');
        }),
      ];

      const available = await refreshSpeechStatus();

      if (!permission) {
        setStatusMessage('Microphone permission is required.');
        return;
      }

      if (!available) {
        setStatusMessage('Tap Mic to try the device speech service.');
        return;
      }

      setStatusMessage('Ready to listen.');
    } catch (error) {
      console.error('Error initializing voice/TTS:', error);
      setStatusMessage('Failed to initialize voice features.');
    }
  }, [
    onSpeechEnd,
    onSpeechError,
    onSpeechPartialResults,
    onSpeechRecognized,
    onSpeechResults,
    onSpeechStart,
    refreshSpeechStatus,
  ]);

  const cleanupVoice = useCallback(async () => {
    try {
      clearListenStartTimeout();
      ttsListenersRef.current.forEach(listener => listener?.remove?.());
      ttsListenersRef.current = [];
      await Tts.stop();
      await Voice.cancel().catch(() => {});
      await Voice.destroy();
      Voice.removeAllListeners();
    } catch (error) {
      console.error('Error destroying voice:', error);
    }
  }, [clearListenStartTimeout]);

  const startListening = async () => {
    if (isProcessing || isSpeaking) {
      return;
    }

    let hasPermission = permissionGranted;
    if (!hasPermission) {
      hasPermission = await requestMicrophonePermission();
      setPermissionGranted(hasPermission);
    }

    if (!hasPermission) {
      setStatusMessage('Please allow microphone access first.');
      Alert.alert(
        'Permission Denied',
        'Please allow microphone access to start listening.',
      );
      return;
    }

    if (speechAvailable === null) {
      await refreshSpeechStatus();
    }

    if (Platform.OS === 'android') {
      try {
        const services = (await Voice.getSpeechRecognitionServices()) || [];
        setSpeechServices(services);
      } catch (error) {
        console.error('Error reading speech services:', error);
      }
    }

    try {
      hasCapturedSpeechRef.current = false;
      setUserText('');
      setAssistantText('');
      setStatusMessage('Starting microphone...');
      await Tts.stop();
      await Voice.cancel().catch(() => {});
      clearListenStartTimeout();
      listenStartTimeoutRef.current = setTimeout(() => {
        setStatusMessage(
          'The speech service did not start. Tap Mic again and speak after the status changes to Listening.',
        );
      }, 3500);
      await Voice.start(
        'en-US',
        Platform.OS === 'android' ? androidVoiceOptions : {},
      );
      setSpeechAvailable(true);
    } catch (error) {
      const message = error?.message || 'Failed to start voice recognition.';
      console.error('Error starting voice recognition:', error);
      clearListenStartTimeout();
      setStatusMessage(message);
      Alert.alert('Voice Start Error', message);
    }
  };

  const stopAllAudio = async () => {
    try {
      clearListenStartTimeout();
      hasCapturedSpeechRef.current = false;
      await Voice.stop().catch(() => {});
      await Voice.cancel().catch(() => {});
      await Tts.stop();
      setIsListening(false);
      setIsSpeaking(false);
      setStatusMessage('Stopped. Ready when you are.');
    } catch (error) {
      console.error('Error stopping audio:', error);
      setStatusMessage('Could not stop audio cleanly.');
    }
  };

  const resetConversation = () => {
    hasCapturedSpeechRef.current = false;
    setUserText('');
    setAssistantText('');
    setStatusMessage('Conversation cleared. Ready to listen.');
  };

  useEffect(() => {
    initializeVoiceAndTTS();

    return () => {
      cleanupVoice();
    };
  }, [cleanupVoice, initializeVoiceAndTTS]);

  const assistantReady = assistantText.trim().length > 0;
  const serviceLabel =
    speechServices.length > 0 ? speechServices[0] : 'speech service unavailable';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#090A12" />
      <View style={styles.shell}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>Voice Assistant</Text>
            <Text style={styles.headerSubtitle}>
              {speechAvailable === false
                ? 'Tap Mic to test speech service'
                : `Voice ready: ${serviceLabel}`}
            </Text>
          </View>
          <View style={styles.avatar}>
            <Image
              source={require('./assets/voice-assistant-logo-transparent.png')}
              style={styles.avatarImage}
            />
          </View>
        </View>

        <ScrollView
          style={styles.chatScroll}
          contentContainerStyle={styles.chatContent}
          showsVerticalScrollIndicator={false}>
          <Text style={styles.sideLabel}>You said</Text>
          <View style={[styles.messageBubble, styles.userBubble]}>
            <Text style={styles.userBubbleText}>
              {userText || 'Tap the mic and speak your question.'}
            </Text>
          </View>

          <Text style={styles.thinkingLabel}>
            {isProcessing ? 'Assistant is thinking...' : 'Assistant reply'}
          </Text>
          <View style={[styles.messageBubble, styles.assistantBubble]}>
            {isProcessing ? (
              <View style={styles.processingRow}>
                <ActivityIndicator color="#6C63FF" />
                <Text style={styles.assistantBubbleText}>
                  Building your answer...
                </Text>
              </View>
            ) : (
              <Text style={styles.assistantBubbleText}>
                {assistantText ||
                  'Your reply will appear here after speech is recognized.'}
              </Text>
            )}
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.actionChip}
              onPress={resetConversation}
              activeOpacity={0.85}>
              <Text style={styles.actionChipText}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionChip,
                !assistantReady && styles.actionChipDisabled,
              ]}
              onPress={speakAssistantReply}
              disabled={!assistantReady}
              activeOpacity={0.85}>
              <Text style={styles.actionChipText}>Sound</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.visualizerCard}>
            <Text style={styles.visualizerLabel}>{statusMessage}</Text>
            <Visualizer active={isListening || isSpeaking} />
          </View>
        </ScrollView>

        <View style={styles.bottomDock}>
          <DockButton
            label="Stop"
            onPress={stopAllAudio}
            disabled={!isListening && !isSpeaking && !isProcessing}
          />
          <DockButton
            label={isListening ? 'Live' : 'Mic'}
            onPress={isListening ? stopAllAudio : startListening}
            disabled={isProcessing || isSpeaking}
            primary
          />
          <DockButton
            label="Sound"
            onPress={speakAssistantReply}
            disabled={!assistantReady}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#090A12',
  },
  shell: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: '#090A12',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  headerTitle: {
    color: '#F4F6FF',
    fontSize: 24,
    fontWeight: '700',
  },
  headerSubtitle: {
    marginTop: 4,
    color: '#8A8FB5',
    fontSize: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 48,
    height: 48,
    resizeMode: 'contain',
  },
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    paddingBottom: 24,
  },
  sideLabel: {
    color: '#767C9F',
    fontSize: 11,
    textAlign: 'right',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  thinkingLabel: {
    color: '#53D6FF',
    fontSize: 11,
    marginTop: 18,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 1.2,
  },
  messageBubble: {
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    maxWidth: '86%',
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#655BFF',
    shadowColor: '#655BFF',
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#242633',
    borderWidth: 1,
    borderColor: '#34384D',
  },
  userBubbleText: {
    color: '#F5F7FF',
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '600',
  },
  assistantBubbleText: {
    color: '#E8EBF8',
    fontSize: 17,
    lineHeight: 25,
  },
  processingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionRow: {
    flexDirection: 'row',
    marginTop: 14,
    gap: 10,
  },
  actionChip: {
    backgroundColor: '#161826',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#2D3150',
  },
  actionChipDisabled: {
    opacity: 0.4,
  },
  actionChipText: {
    color: '#CCD3FF',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  visualizerCard: {
    marginTop: 28,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#1E2236',
    backgroundColor: '#0F1220',
    paddingVertical: 28,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  visualizerLabel: {
    color: '#AAB1DA',
    fontSize: 13,
    marginBottom: 22,
    textAlign: 'center',
  },
  visualizerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 70,
  },
  visualizerBar: {
    width: 9,
    borderRadius: 999,
  },
  visualizerBarActive: {
    backgroundColor: '#19D2FF',
  },
  visualizerBarIdle: {
    backgroundColor: '#2A355A',
  },
  bottomDock: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 14,
  },
  dockButton: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#171A28',
    borderWidth: 1,
    borderColor: '#2D3150',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockButtonPrimary: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#7A63FF',
    borderColor: '#9989FF',
    shadowColor: '#7A63FF',
    shadowOffset: {width: 0, height: 12},
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 12,
  },
  dockButtonDisabled: {
    opacity: 0.45,
  },
  dockButtonLabel: {
    color: '#C6CBF1',
    fontSize: 14,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  dockButtonLabelPrimary: {
    color: '#F7F4FF',
  },
});
