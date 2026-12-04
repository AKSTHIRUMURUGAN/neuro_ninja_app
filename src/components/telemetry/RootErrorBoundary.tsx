import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { telemetry } from '../../services/telemetry/telemetry-service';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class RootErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    telemetry.captureError(error, {
      subsystem: 'react_root_boundary',
      componentStackLength: info.componentStack?.length ?? 0,
    });
  }

  private handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.container}>
          <View style={styles.card}>
            <Text style={styles.badge}>NEURONINJA RECOVERY</Text>
            <Text style={styles.title}>Something went wrong</Text>
            <Text style={styles.body}>
              The error was logged automatically. Your local habits, tasks, and finance data are safe.
            </Text>
            <TouchableOpacity style={styles.btn} onPress={this.handleReset} activeOpacity={0.8}>
              <Text style={styles.btnText}>Reload Screen</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070A11',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#0F1829',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(0, 230, 153, 0.3)',
    gap: 10,
  },
  badge: {
    color: '#00E699',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '900',
  },
  body: {
    color: '#94A3B8',
    fontSize: 13.5,
    lineHeight: 20,
  },
  btn: {
    marginTop: 8,
    backgroundColor: '#00E699',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: {
    color: '#070A11',
    fontSize: 14,
    fontWeight: '900',
  },
});
