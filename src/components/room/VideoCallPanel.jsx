import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/overlays.jsx';
import {
  MEDIA_PERMISSION_LABELS,
  MEDIA_PERMISSION_STATES,
  isEmbeddedInIframe,
} from '@/lib/mediaPermissions.js';
import { formatDuration } from '@/lib/utils.js';

const CALL_LABELS = {
  idle: 'Call Idle',
  connecting: 'Connecting Peer...',
  connected: 'Connected',
  reconnecting: 'Reconnecting...',
  ended: 'Call Ended',
  error: 'Media Notice',
};

const PERMISSION_STYLES = {
  [MEDIA_PERMISSION_STATES.NOT_REQUESTED]: {
    dot: 'bg-muted-foreground/50',
    text: 'text-muted-foreground',
  },
  [MEDIA_PERMISSION_STATES.REQUESTING]: {
    dot: 'bg-[#4F46E5] dark:bg-[#A5B4FC] animate-pulse',
    text: 'text-[#4F46E5] dark:text-[#A5B4FC]',
  },
  [MEDIA_PERMISSION_STATES.GRANTED]: {
    dot: 'bg-[#15803D] dark:bg-[#34D399]',
    text: 'text-[#15803D] dark:text-[#34D399]',
  },
  [MEDIA_PERMISSION_STATES.DENIED]: {
    dot: 'bg-[#DC2626] dark:bg-[#F87171]',
    text: 'text-[#DC2626] dark:text-[#F87171]',
  },
  [MEDIA_PERMISSION_STATES.UNAVAILABLE]: {
    dot: 'bg-[#D97706] dark:bg-[#FBBF24]',
    text: 'text-[#B45309] dark:text-[#FBBF24]',
  },
};

function PermissionStateItem({ label, state }) {
  const normalized =
    MEDIA_PERMISSION_LABELS[state] ? state : MEDIA_PERMISSION_STATES.NOT_REQUESTED;
  const style = PERMISSION_STYLES[normalized];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
      <span className="text-muted-foreground">{label}:</span>
      <span className={`font-medium ${style.text}`}>
        {MEDIA_PERMISSION_LABELS[normalized]}
      </span>
    </span>
  );
}

export function VideoCallPanel({
  callStatus,
  callError,
  mediaError,
  localStream,
  remoteStream,
  micEnabled,
  cameraEnabled,
  micPermissionState = MEDIA_PERMISSION_STATES.NOT_REQUESTED,
  cameraPermissionState = MEDIA_PERMISSION_STATES.NOT_REQUESTED,
  requestingMic = false,
  requestingCamera = false,
  remoteMediaState,
  callDurationSeconds,
  localRoleLabel = 'You',
  remoteRoleLabel = 'Participant',
  remoteParticipantName,
  sessionCompleted = false,
  consentPromptOpen = false,
  onConfirmMediaConsent,
  onDismissMediaConsent,
  onStartCall,
  onEndCall,
  onToggleMic,
  onToggleCamera,
  onRetryMedia,
  onClearMediaError,
  onReconnectCall,
}) {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const [selectedCamera, setSelectedCamera] = useState(true);
  const [selectedMicrophone, setSelectedMicrophone] = useState(true);

  useEffect(() => {
    if (consentPromptOpen) {
      setSelectedCamera(true);
      setSelectedMicrophone(true);
    }
  }, [consentPromptOpen]);

  const inCall =
    callStatus === 'connecting' ||
    callStatus === 'connected' ||
    callStatus === 'reconnecting';

  const showLocalPip = Boolean(cameraEnabled || (inCall && localStream));

  useEffect(() => {
    const videoEl = localVideoRef.current;
    if (!videoEl) return;
    videoEl.srcObject = localStream || null;
    if (localStream) {
      videoEl.play().catch(() => {});
    }
  }, [localStream, cameraEnabled, showLocalPip]);

  useEffect(() => {
    const videoEl = remoteVideoRef.current;
    if (!videoEl) return;
    videoEl.srcObject = remoteStream || null;
    if (remoteStream) {
      videoEl.play().catch(() => {});
    }
  }, [remoteStream]);

  const remoteHasLiveVideo = Boolean(
    remoteStream &&
      remoteStream.getVideoTracks().some((track) => track.readyState === 'live') &&
      remoteMediaState?.cameraEnabled
  );

  const remoteName = remoteParticipantName || remoteRoleLabel;
  const remoteMicPerm =
    remoteMediaState?.micPermission || MEDIA_PERMISSION_STATES.NOT_REQUESTED;
  const remoteCamPerm =
    remoteMediaState?.cameraPermission || MEDIA_PERMISSION_STATES.NOT_REQUESTED;

  const activeErrorMessage = mediaError?.message || callError;
  const activeInstructions = mediaError?.instructions || '';
  const canRetryError = mediaError ? mediaError.canRetryDirectly : Boolean(callError);
  const showOpenNewTab = Boolean(
    (mediaError?.policyBlocked || mediaError?.permanentlyBlocked) && isEmbeddedInIframe()
  );

  let remoteWaitingText = 'Start camera or mic, or join call to connect';
  if (inCall && !remoteStream) {
    if (remoteCamPerm === MEDIA_PERMISSION_STATES.DENIED) {
      remoteWaitingText = `${remoteName} denied camera permission`;
    } else if (remoteCamPerm === MEDIA_PERMISSION_STATES.UNAVAILABLE) {
      remoteWaitingText = `${remoteName}'s camera is unavailable`;
    } else {
      remoteWaitingText = `Waiting for ${remoteName} video stream...`;
    }
  } else if (!inCall && cameraEnabled) {
    remoteWaitingText = 'Camera preview ready — click Join Call to connect';
  }

  let remoteVideoOffText = `${remoteName} turned camera off`;
  if (remoteCamPerm === MEDIA_PERMISSION_STATES.DENIED) {
    remoteVideoOffText = `${remoteName} denied camera permission`;
  } else if (remoteCamPerm === MEDIA_PERMISSION_STATES.UNAVAILABLE) {
    remoteVideoOffText = `${remoteName}'s camera is unavailable`;
  }

  let remoteMicTag = '';
  if (!remoteMediaState?.micEnabled) {
    if (remoteMicPerm === MEDIA_PERMISSION_STATES.DENIED) {
      remoteMicTag = ' · Mic Denied';
    } else if (remoteMicPerm === MEDIA_PERMISSION_STATES.UNAVAILABLE) {
      remoteMicTag = ' · No Mic';
    } else {
      remoteMicTag = ' · Muted';
    }
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-foreground" />
          <span className="text-xs font-semibold text-foreground">
            {CALL_LABELS[callStatus] || 'Video Call'}
          </span>
        </div>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {callStatus === 'connected' ? formatDuration(callDurationSeconds) : '1:1 WebRTC'}
        </span>
      </div>

      {/* Video Stage */}
      <div className="bg-pastel-mesh relative aspect-video w-full overflow-hidden">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`h-full w-full object-cover ${remoteHasLiveVideo ? 'opacity-100 bg-[#0B0B0D]' : 'opacity-0'}`}
        />

        {!remoteStream && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card shadow-xs">
              <Video className="h-5 w-5 text-foreground" />
            </div>
            <p className="mt-2.5 text-xs font-medium text-foreground">{remoteWaitingText}</p>
          </div>
        )}

        {remoteStream && !remoteHasLiveVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card shadow-xs">
              <VideoOff className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="mt-2 text-xs font-medium text-foreground">{remoteVideoOffText}</p>
          </div>
        )}

        {/* Remote Participant Label */}
        {remoteStream && (
          <div className="absolute bottom-2.5 left-2.5 rounded-lg border border-border bg-card/90 backdrop-blur-xs px-2.5 py-1 text-[11px] font-medium text-foreground">
            <span>{remoteName}</span>
            {remoteMicTag && <span className="text-muted-foreground">{remoteMicTag}</span>}
          </div>
        )}

        {/* Local Video PiP */}
        {showLocalPip && (
          <div className="absolute bottom-2.5 right-2.5 h-20 w-28 overflow-hidden rounded-xl border border-border bg-card shadow-md">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            {!cameraEnabled && (
              <div className="absolute inset-0 flex items-center justify-center bg-secondary text-[10px] text-muted-foreground">
                Camera Off
              </div>
            )}
          </div>
        )}
      </div>

      {/* Explicit Permission States for Both Users */}
      <div
        className="space-y-1 border-t border-border bg-secondary/40 px-3 py-2 text-[11px]"
        aria-label="Camera and microphone permission statuses"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="font-medium text-foreground">You ({localRoleLabel})</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <PermissionStateItem label="Mic" state={micPermissionState} />
            <PermissionStateItem label="Camera" state={cameraPermissionState} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="truncate font-medium text-foreground">{remoteName}</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <PermissionStateItem label="Mic" state={remoteMicPerm} />
            <PermissionStateItem label="Camera" state={remoteCamPerm} />
          </div>
        </div>
      </div>

      {activeErrorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 border-t border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="font-medium leading-relaxed break-words">{activeErrorMessage}</p>
            {activeInstructions && (
              <p className="rounded-lg border border-destructive/20 bg-card/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground break-words">
                {activeInstructions}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {canRetryError && onRetryMedia && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onRetryMedia()}
                  disabled={requestingMic || requestingCamera || sessionCompleted}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>
                    {mediaError?.kind === 'video'
                      ? 'Retry Camera'
                      : mediaError?.kind === 'audio'
                        ? 'Retry Mic'
                        : 'Retry'}
                  </span>
                </Button>
              )}
              {showOpenNewTab && typeof window !== 'undefined' && (
                <Button asChild size="sm" variant="outline" className="h-7 px-2.5 text-[11px]">
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Open in New Tab</span>
                  </a>
                </Button>
              )}
            </div>
          </div>
          {onClearMediaError && (
            <button
              type="button"
              onClick={onClearMediaError}
              aria-label="Dismiss media notice"
              className="rounded p-0.5 text-destructive/80 transition-colors hover:bg-destructive/15 hover:text-destructive cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Controls Bar — Independent Mic, Camera, and Call Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onToggleMic}
            disabled={requestingMic || sessionCompleted}
            aria-pressed={micEnabled}
            title={
              micEnabled
                ? 'Mute microphone'
                : micPermissionState === MEDIA_PERMISSION_STATES.GRANTED
                  ? 'Unmute microphone'
                  : 'Enable microphone (requests permission)'
            }
            className={
              !micEnabled
                ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:border-red-300 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
                : ''
            }
          >
            {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            <span>
              {requestingMic
                ? 'Requesting...'
                : micEnabled
                  ? 'Mic On'
                  : micPermissionState === MEDIA_PERMISSION_STATES.GRANTED
                    ? 'Unmute'
                    : 'Enable Mic'}
            </span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onToggleCamera}
            disabled={requestingCamera || sessionCompleted}
            aria-pressed={cameraEnabled}
            title={
              cameraEnabled
                ? 'Turn camera off'
                : cameraPermissionState === MEDIA_PERMISSION_STATES.GRANTED
                  ? 'Start camera'
                  : 'Enable camera (requests permission)'
            }
            className={
              !cameraEnabled
                ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:border-red-300 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
                : ''
            }
          >
            {cameraEnabled ? (
              <Video className="h-3.5 w-3.5" />
            ) : (
              <VideoOff className="h-3.5 w-3.5" />
            )}
            <span>
              {requestingCamera
                ? 'Requesting...'
                : cameraEnabled
                  ? 'Cam On'
                  : cameraPermissionState === MEDIA_PERMISSION_STATES.GRANTED
                    ? 'Cam Off'
                    : 'Enable Cam'}
            </span>
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          {!inCall ? (
            <Button
              type="button"
              size="sm"
              onClick={onStartCall}
              disabled={requestingMic || requestingCamera || sessionCompleted}
            >
              <Phone className="h-3.5 w-3.5" />
              <span>{callStatus === 'ended' ? 'Rejoin Call' : 'Join Call'}</span>
            </Button>
          ) : (
            <>
              {(callStatus === 'reconnecting' || callStatus === 'error') && (
                <Button type="button" size="sm" variant="outline" onClick={onReconnectCall}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </Button>
              )}
              <Button type="button" size="sm" variant="destructive" onClick={onEndCall}>
                <PhoneOff className="h-3.5 w-3.5" />
                <span>Leave</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* First-Use Combined Camera & Microphone Consent Modal */}
      <Dialog
        open={Boolean(consentPromptOpen && !sessionCompleted)}
        onOpenChange={(open) => {
          if (!open) {
            onDismissMediaConsent?.();
          }
        }}
      >
        <DialogContent className="max-w-md p-6">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-pastel-mesh">
            <div className="flex items-center gap-1.5 text-foreground">
              <Video className="h-4 w-4" aria-hidden="true" />
              <Mic className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>

          <DialogHeader className="text-center sm:text-center">
            <DialogTitle>Ready to join your session?</DialogTitle>
            <DialogDescription>
              Allow camera and microphone access to communicate with your mentor or student.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 pt-1" role="group" aria-label="Device options">
            <button
              type="button"
              role="checkbox"
              aria-checked={selectedCamera}
              onClick={() => setSelectedCamera((prev) => !prev)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selectedCamera
                  ? 'border-foreground/30 bg-secondary'
                  : 'border-border bg-card hover:bg-secondary/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground">
                  <Video className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Camera</p>
                  <p className="text-xs text-muted-foreground">Share your video.</p>
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                  selectedCamera
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-input bg-card text-transparent'
                }`}
              >
                <Check className="h-3.5 w-3.5" />
              </span>
            </button>

            <button
              type="button"
              role="checkbox"
              aria-checked={selectedMicrophone}
              onClick={() => setSelectedMicrophone((prev) => !prev)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selectedMicrophone
                  ? 'border-foreground/30 bg-secondary'
                  : 'border-border bg-card hover:bg-secondary/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground">
                  <Mic className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Microphone</p>
                  <p className="text-xs text-muted-foreground">Share your audio.</p>
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                  selectedMicrophone
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-input bg-card text-transparent'
                }`}
              >
                <Check className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onDismissMediaConsent?.()}
            >
              Not Now
            </Button>
            <Button
              type="button"
              onClick={() =>
                onConfirmMediaConsent?.({
                  camera: selectedCamera,
                  microphone: selectedMicrophone,
                })
              }
            >
              Continue
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
