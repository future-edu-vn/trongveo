#include <cstdio>
extern "C" { int tv7z_main(int n, char **a); extern FILE *tv7z_ra; int tv_7z(int n, char **a, const char *log); }
// 7-Zip gốc là chương trình dòng lệnh; bản dựng cho iOS đổi main thành tv7z_main và in vào tv7z_ra (xem tools/dung-ios-thu-vien.sh)
FILE *tv7z_ra = nullptr;
int tv_7z(int n, char **a, const char *log) { tv7z_ra = fopen(log, "w"); if (!tv7z_ra) return 8; setvbuf(tv7z_ra, nullptr, _IOLBF, 4096); int r = tv7z_main(n, a); fclose(tv7z_ra); tv7z_ra = nullptr; return r; }
