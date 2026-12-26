// Bộ lọc trên đường tiếng của AVPlayer. Chạy trong luồng âm thanh: không cấp phát, không khóa.
#include "TrongVeo-Cau.h"
#include <math.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>
#define VONG (1 << 18)
static float V[VONG][2]; static atomic_llong W; static atomic_int HZ; static atomic_int LAN; static int E_on; static double E_pre, E_g[10];
typedef struct { double hz; int kenh, lan, float_; double b[10][5], z[10][2][2], gain; int on; } Loc;
static const double TAN[10] = {31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000};
void tv_eq(int on, double pre, const double *g) { E_on = on; E_pre = pre; memcpy(E_g, g, sizeof E_g); atomic_fetch_add(&LAN, 1); }
static void tinh(Loc *l) {
  l->lan = atomic_load(&LAN); l->on = E_on; double cao = 0; for (int i = 0; i < 10; i++) cao = fmax(cao, E_g[i]); l->gain = pow(10, (E_pre - cao) / 20);
  for (int i = 0; i < 10; i++) { double A = pow(10, E_g[i] / 40), w = 2 * M_PI * fmin(TAN[i], l->hz * .45) / l->hz, c = cos(w), s = sin(w), a0, a1, a2, b0, b1, b2;
    if (i == 0 || i == 9) { double al = s / 2 * M_SQRT2, r = 2 * sqrt(A) * al, k = i == 0 ? 1 : -1; b0 = A * ((A + 1) - k * (A - 1) * c + r); b1 = k * 2 * A * ((A - 1) - k * (A + 1) * c); b2 = A * ((A + 1) - k * (A - 1) * c - r); a0 = (A + 1) + k * (A - 1) * c + r; a1 = -k * 2 * ((A - 1) + k * (A + 1) * c); a2 = (A + 1) + k * (A - 1) * c - r; }
    else { double al = s / 2.2; b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    l->b[i][0] = b0 / a0; l->b[i][1] = b1 / a0; l->b[i][2] = b2 / a0; l->b[i][3] = a1 / a0; l->b[i][4] = a2 / a0; }
}
static void init(MTAudioProcessingTapRef t, void *c, void **o) { *o = calloc(1, sizeof(Loc)); }
static void bo(MTAudioProcessingTapRef t) { free(MTAudioProcessingTapGetStorage(t)); }
static void chuan(MTAudioProcessingTapRef t, CMItemCount n, const AudioStreamBasicDescription *f) { Loc *l = MTAudioProcessingTapGetStorage(t); l->hz = f->mSampleRate; l->kenh = f->mChannelsPerFrame; l->float_ = (f->mFormatFlags & kAudioFormatFlagIsFloat) && (f->mFormatFlags & kAudioFormatFlagIsNonInterleaved); memset(l->z, 0, sizeof l->z); tinh(l); }
static void thoi(MTAudioProcessingTapRef t) { }
static void chay(MTAudioProcessingTapRef t, CMItemCount n, MTAudioProcessingTapFlags c, AudioBufferList *b, CMItemCount *ra, MTAudioProcessingTapFlags *co) {
  if (MTAudioProcessingTapGetSourceAudio(t, n, b, co, NULL, ra) != noErr) return; Loc *l = MTAudioProcessingTapGetStorage(t); if (!l->float_ || b->mNumberBuffers < 1) return; int m = (int)*ra; float *x[2] = {b->mBuffers[0].mData, b->mBuffers[b->mNumberBuffers > 1].mData};
  long long w = atomic_load(&W); for (int i = 0; i < m; i++) { float *v = V[(w + i) & (VONG - 1)]; v[0] = x[0][i]; v[1] = x[1][i]; } atomic_store(&HZ, (int)l->hz); atomic_store(&W, w + m);
  if (l->lan != atomic_load(&LAN)) tinh(l); if (!l->on) return;
  for (int k = 0; k < 2 && k < (int)b->mNumberBuffers; k++) for (int i = 0; i < m; i++) { double s = x[k][i] * l->gain; for (int j = 0; j < 10; j++) { double *q = l->b[j], *z = l->z[j][k], y = q[0] * s + z[0]; z[0] = q[1] * s - q[3] * y + z[1]; z[1] = q[2] * s - q[4] * y; s = y; } x[k][i] = (float)s; }
}
MTAudioProcessingTapRef tv_tap(void) { /* cấu trúc này của Apple nén lề 4 byte: phải gán lúc chạy, hằng số chứa con trỏ lệch lề thì không liên kết được cho iPhone thật */ MTAudioProcessingTapCallbacks c; memset(&c, 0, sizeof c); c.version = kMTAudioProcessingTapCallbacksVersion_0; c.init = init; c.finalize = bo; c.prepare = chuan; c.unprepare = thoi; c.process = chay; MTAudioProcessingTapRef t = NULL; MTAudioProcessingTapCreate(kCFAllocatorDefault, &c, kMTAudioProcessingTapCreationFlag_PreEffects, &t); return t; }
void tv_vu(double *lr) { long long w = atomic_load(&W); int n = atomic_load(&HZ) / 20; double a = 0, b = 0; if (n > w) n = (int)w; for (int i = 1; i <= n; i++) { float *v = V[(w - i) & (VONG - 1)]; a += v[0] * v[0]; b += v[1] * v[1]; } lr[0] = n ? sqrt(a / n) : 0; lr[1] = n ? sqrt(b / n) : 0; }
void tv_pho(double *r) {
  enum { N = 2048 }; double x[N], y[N] = {0}; long long w = atomic_load(&W); int hz = atomic_load(&HZ); if (w < N || !hz) { for (int i = 0; i < 32; i++) r[i] = -120; return; }
  for (int i = 0; i < N; i++) { float *v = V[(w - N + i) & (VONG - 1)]; x[i] = (v[0] + v[1]) / 2 * (.42 - .5 * cos(2 * M_PI * i / N) + .08 * cos(4 * M_PI * i / N)); }
  for (int i = 1, j = 0; i < N; i++) { int b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { double q = x[i]; x[i] = x[j]; x[j] = q; } }
  for (int d = 2; d <= N; d <<= 1) for (int h = d / 2, k = 0; k < h; k++) { double c = cos(-2 * M_PI * k / d), s = sin(-2 * M_PI * k / d); for (int i = k; i < N; i += d) { double a = x[i + h] * c - y[i + h] * s, b = x[i + h] * s + y[i + h] * c; x[i + h] = x[i] - a; y[i + h] = y[i] - b; x[i] += a; y[i] += b; } }
  double u = hz / (double)N; for (int i = 0; i < 32; i++) { int a = fmax(1, (int)(45 * pow(340, i / 32.0) / u)), b = fmin(N / 2 - 1, fmax(a, (int)(45 * pow(340, (i + 1) / 32.0) / u) - 1)); double m = 0; for (int k = a; k <= b; k++) m = fmax(m, x[k] * x[k] + y[k] * y[k]); r[i] = fmax(-120, round(100 * log10(m / N / N + 1e-12)) / 10); }
}
int tv_mau(short *ra, int max, int *hz, long long *tong) { long long w = atomic_load(&W); int n = atomic_load(&HZ); *hz = n; *tong = w; if (n > max) n = max; if (n > w) n = (int)w; for (int i = 0; i < n; i++) { float v = V[(w - n + i) & (VONG - 1)][0] * 32767; ra[i] = (short)fmaxf(-32768, fminf(32767, v)); } return n; }
