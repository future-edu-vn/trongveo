// Cầu nối Swift với phần C: FFmpeg, 7-Zip, xử lý tiếng
#include <zlib.h>
#include <MediaToolbox/MediaToolbox.h>
#include <CommonCrypto/CommonCrypto.h>
typedef void (*tv_cb)(void *ctx, const char *k, const void *v, int n);
/* Đọc thẻ và thông số: gọi cb cho từng mục (thẻ dạng chữ; "#sr" "#bits" "#ma" "#dai" dạng chữ; "#bia" là ảnh nếu xin) */
int tv_doc(const char *path, int bia, void *ctx, tv_cb cb);
/* Giải mã ra FLAC, 0 là xong */
int tv_doi(const char *in, const char *out);
/* 7-Zip chạy trong ứng dụng; chữ in ra nằm trong tệp log */
int tv_7z(int n, char **a, const char *log);
/* Bộ lọc gắn vào đường tiếng: equalizer 10 dải, đo mức và phổ */
MTAudioProcessingTapRef tv_tap(void) CF_RETURNS_RETAINED;
void tv_eq(int on, double pre, const double *g);
void tv_vu(double *lr); void tv_pho(double *b32);
int tv_mau(short *ra, int max, int *hz, long long *tong);
