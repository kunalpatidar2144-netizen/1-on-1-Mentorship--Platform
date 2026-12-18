/**
 * Inspects browser support, HTTPS/localhost secure context, Permissions-Policy
 * iframe restrictions, hardware availability, and Permissions API states
 * without ever blocking native navigator.mediaDevices.getUserMedia() prompts.
 */

export const MEDIA_PERMISSION_STATES = {
  NOT_REQUESTED: 'not_requested',
  REQUESTING: 'requesting',
  GRANTED: 'granted',
  DENIED: 'denied',
  UNAVAILABLE: 'unavailable',
};

export const MEDIA_PERMISSION_LABELS = {
  [MEDIA_PERMISSION_STATES.NOT_REQUESTED]: 'Not requested',
  [MEDIA_PERMISSION_STATES.REQUESTING]: 'Requesting permission',
  [MEDIA_PERMISSION_STATES.GRANTED]: 'Granted',
  [MEDIA_PERMISSION_STATES.DENIED]: 'Denied',
  [MEDIA_PERMISSION_STATES.UNAVAILABLE]: 'Device unavailable',
};

export const VALID_MEDIA_PERMISSION_VALUES = new Set(Object.values(MEDIA_PERMISSION_STATES));

export function isValidMediaPermissionState(value) {
  return VALID_MEDIA_PERMISSION_VALUES.has(value);
}

export function checkMediaEnvironment() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      secureContext: false,
      reason: 'unsupported',
      permissionState: MEDIA_PERMISSION_STATES.UNAVAILABLE,
      message: 'Camera and microphone access is only available in a browser environment.',
      instructions: 'Open this session in a desktop or mobile web browser to join the call.',
    };
  }

  if (!window.isSecureContext) {
    return {
      supported: false,
      secureContext: false,
      reason: 'insecure_origin',
      permissionState: MEDIA_PERMISSION_STATES.DENIED,
      message:
        'Camera and microphone access requires a secure HTTPS connection (or localhost). Chat and code editing remain active.',
      instructions:
        'Open this session URL over HTTPS (or localhost) so your browser can prompt for camera and microphone permissions.',
    };
  }

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return {
      supported: false,
      secureContext: true,
      reason: 'unsupported',
      permissionState: MEDIA_PERMISSION_STATES.UNAVAILABLE,
      message:
        'Your browser does not support live camera and microphone access (getUserMedia). Chat and code editing remain active.',
      instructions:
        'Update your browser or switch to a recent version of Chrome, Edge, Firefox, or Safari.',
    };
  }

  return {
    supported: true,
    secureContext: true,
    reason: null,
    permissionState: null,
    message: '',
    instructions: '',
  };
}

/**
 * Checks whether the current document or embedded iframe explicitly disallows
 * camera or microphone via Permissions-Policy / Feature-Policy.
 */
export function isFeaturePolicyBlocked(kind = 'media') {
  if (typeof document === 'undefined') return false;
  const policy = document.permissionsPolicy || document.featurePolicy;
  if (!policy || typeof policy.allowsFeature !== 'function') {
    return false;
  }
  try {
    if (kind === 'video') return !policy.allowsFeature('camera');
    if (kind === 'audio') return !policy.allowsFeature('microphone');
    return !policy.allowsFeature('camera') && !policy.allowsFeature('microphone');
  } catch {
    return false;
  }
}

export function isEmbeddedInIframe() {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Safely queries browser permission state ('granted' | 'prompt' | 'denied' | 'unknown').
 * Browsers like Firefox and Safari may reject 'camera'/'microphone' permission queries.
 */
export async function queryMediaPermissionState(kind) {
  const permissionName = kind === 'video' ? 'camera' : 'microphone';
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({ name: permissionName });
    return status?.state || 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function getMediaPermissionSnapshot() {
  const [video, audio] = await Promise.all([
    queryMediaPermissionState('video'),
    queryMediaPermissionState('audio'),
  ]);
  return { video, audio };
}

/**
 * Checks if audioinput / videoinput hardware exists without requesting permissions.
 */
export async function inspectAvailableMediaDevices() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return { hasAudioInput: true, hasVideoInput: true, known: false };
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return {
      hasAudioInput: devices.some((d) => d.kind === 'audioinput'),
      hasVideoInput: devices.some((d) => d.kind === 'videoinput'),
      known: true,
    };
  } catch {
    return { hasAudioInput: true, hasVideoInput: true, known: false };
  }
}

function buildBrowserSettingsInstructions(Label, embedded) {
  if (embedded) {
    return `Browser Settings: Click the site settings / lock icon in your address bar to set ${Label} to Allow (or click Open in New Tab if embedded frame permissions are restricted), then click Retry.`;
  }
  return `Browser Settings: Click the lock / site settings icon next to the URL in your browser address bar, change ${Label} permission to "Allow", then click Retry.`;
}

/**
 * Maps a getUserMedia DOMException to an accurate, actionable classification:
 * - insecure_origin
 * - unsupported
 * - policy_blocked (iframe / Permissions-Policy restriction)
 * - system_denied (OS-level privacy block)
 * - permission_denied (user dismissed or declined the prompt just now)
 * - permanently_blocked (blocked in browser site settings)
 * - not_found (no camera/mic hardware detected)
 * - in_use (hardware busy in another app/tab)
 * - overconstrained
 * - aborted / unknown
 */
export async function classifyMediaError(error, kind = 'media', options = {}) {
  const env = checkMediaEnvironment();
  if (!env.supported) {
    return {
      code: env.reason,
      permissionState: env.permissionState,
      canRetryDirectly: false,
      permanentlyBlocked: false,
      policyBlocked: false,
      message: env.message,
      instructions: env.instructions,
    };
  }

  const { priorStates = null } = options;

  const label =
    kind === 'video' ? 'camera' : kind === 'audio' ? 'microphone' : 'camera and microphone';
  const Label =
    kind === 'video' ? 'Camera' : kind === 'audio' ? 'Microphone' : 'Camera and microphone';
  const retryButtonLabel =
    kind === 'video' ? 'Retry Camera' : kind === 'audio' ? 'Retry Mic' : 'Retry';

  const name = error?.name || '';
  const rawMessage = String(error?.message || '').toLowerCase();
  const embedded = isEmbeddedInIframe();

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    // 1. Check Permissions-Policy / embedded iframe restriction first
    if (
      isFeaturePolicyBlocked(kind) ||
      rawMessage.includes('permissions policy') ||
      rawMessage.includes('feature policy')
    ) {
      return {
        code: 'policy_blocked',
        permissionState: MEDIA_PERMISSION_STATES.DENIED,
        canRetryDirectly: true,
        permanentlyBlocked: false,
        policyBlocked: true,
        message: embedded
          ? `${Label} access is restricted inside this embedded frame. Your session, chat, and code editor remain active.`
          : `${Label} access is restricted by this page's Permissions-Policy header. Your session, chat, and code editor remain active.`,
        instructions: embedded
          ? `Open this session page in a separate browser tab or allow ${label} permissions for this site, then click ${retryButtonLabel}.`
          : buildBrowserSettingsInstructions(Label, false),
      };
    }

    // 2. Check OS-level privacy denial (Chrome/Edge report "Permission denied by system")
    if (rawMessage.includes('by system') || rawMessage.includes('system')) {
      return {
        code: 'system_denied',
        permissionState: MEDIA_PERMISSION_STATES.DENIED,
        canRetryDirectly: true,
        permanentlyBlocked: true,
        policyBlocked: false,
        message: `Your operating system is blocking browser access to your ${label}. Chat and code editing remain active.`,
        instructions: `System Settings: Open your device Privacy & Security settings, allow ${Label} access for your browser, then click ${retryButtonLabel}.`,
      };
    }

    // 3. Explicit user dismissal in Chrome ("Permission dismissed")
    if (rawMessage.includes('dismiss')) {
      return {
        code: 'permission_denied',
        permissionState: MEDIA_PERMISSION_STATES.DENIED,
        canRetryDirectly: true,
        permanentlyBlocked: false,
        policyBlocked: false,
        message: `You dismissed the ${label} permission prompt. Chat and code editing remain active.`,
        instructions: `Click ${retryButtonLabel} and select "Allow" when your browser prompts, or enable ${Label} in your address bar site settings.`,
      };
    }

    // 4. Distinguish prompt denial vs blocked in browser site settings
    const afterStates = await getMediaPermissionSnapshot();

    const isBlockedNow =
      kind === 'video'
        ? afterStates.video === 'denied'
        : kind === 'audio'
          ? afterStates.audio === 'denied'
          : afterStates.video === 'denied' || afterStates.audio === 'denied';

    const wasAlreadyBlocked =
      kind === 'video'
        ? priorStates?.video === 'denied' && afterStates.video === 'denied'
        : kind === 'audio'
          ? priorStates?.audio === 'denied' && afterStates.audio === 'denied'
          : priorStates?.video === 'denied' &&
            priorStates?.audio === 'denied' &&
            afterStates.video === 'denied' &&
            afterStates.audio === 'denied';

    if (wasAlreadyBlocked || isBlockedNow) {
      return {
        code: 'permanently_blocked',
        permissionState: MEDIA_PERMISSION_STATES.DENIED,
        canRetryDirectly: true,
        permanentlyBlocked: true,
        policyBlocked: false,
        message: `${Label} permission is blocked in your browser. Your session, chat, and code editor remain active.`,
        instructions: buildBrowserSettingsInstructions(Label, embedded),
      };
    }

    return {
      code: 'permission_denied',
      permissionState: MEDIA_PERMISSION_STATES.DENIED,
      canRetryDirectly: true,
      permanentlyBlocked: false,
      policyBlocked: false,
      message: `${Label} permission was denied. Your session, chat, and code editor remain active.`,
      instructions: `Click ${retryButtonLabel} and choose "Allow" when prompted, or update ${Label} access in your browser's address bar site settings.`,
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    const devices = await inspectAvailableMediaDevices();
    let message =
      kind === 'video'
        ? 'No camera was detected on this device. You can continue with audio, chat, and code editing.'
        : kind === 'audio'
          ? 'No microphone was detected on this device. You can continue with video, chat, and code editing.'
          : 'No camera or microphone was detected on this device. Chat and code editing remain active.';

    if (kind === 'media' && devices.known) {
      if (!devices.hasAudioInput && !devices.hasVideoInput) {
        message =
          'No camera or microphone was found on this device. Chat and code editing remain active.';
      } else if (!devices.hasVideoInput) {
        message =
          'No camera was found on this device. Connect a camera or enable your microphone to join with audio.';
      } else if (!devices.hasAudioInput) {
        message =
          'No microphone was found on this device. Connect a microphone or enable your camera to join with video.';
      }
    }

    return {
      code: 'not_found',
      permissionState: MEDIA_PERMISSION_STATES.UNAVAILABLE,
      canRetryDirectly: true,
      permanentlyBlocked: false,
      policyBlocked: false,
      message,
      instructions: `Connect or select a working ${label} in your browser/OS settings, then click ${retryButtonLabel}.`,
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'in_use',
      permissionState: MEDIA_PERMISSION_STATES.UNAVAILABLE,
      canRetryDirectly: true,
      permanentlyBlocked: false,
      policyBlocked: false,
      message: `Your ${label} is currently unavailable because another app or browser tab is using it. Chat and code editing remain active.`,
      instructions: `Close any other application or tab using your ${label}, then click ${retryButtonLabel}.`,
    };
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'overconstrained',
      permissionState: MEDIA_PERMISSION_STATES.UNAVAILABLE,
      canRetryDirectly: true,
      permanentlyBlocked: false,
      policyBlocked: false,
      message: `Your ${label} could not match the requested settings.`,
      instructions: `Click ${retryButtonLabel} to retry with default device settings.`,
    };
  }

  if (name === 'SecurityError') {
    return {
      code: 'insecure_origin',
      permissionState: MEDIA_PERMISSION_STATES.DENIED,
      canRetryDirectly: false,
      permanentlyBlocked: false,
      policyBlocked: true,
      message:
        'Browser security settings prevented media access. Chat and code editing remain active.',
      instructions:
        'Ensure this session page is loaded over HTTPS (or localhost) and not blocked by an embedded frame policy.',
    };
  }

  if (name === 'AbortError') {
    return {
      code: 'aborted',
      permissionState: MEDIA_PERMISSION_STATES.UNAVAILABLE,
      canRetryDirectly: true,
      permanentlyBlocked: false,
      policyBlocked: false,
      message: `Could not start your ${label}.`,
      instructions: `Check your device connection and click ${retryButtonLabel}.`,
    };
  }

  return {
    code: 'unknown',
    permissionState: MEDIA_PERMISSION_STATES.UNAVAILABLE,
    canRetryDirectly: true,
    permanentlyBlocked: false,
    policyBlocked: false,
    message: `Unable to access your ${label}. Chat and code editing remain active.`,
    instructions: `Verify your device and browser permissions, then click ${retryButtonLabel}.`,
  };
}
