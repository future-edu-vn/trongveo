#include <libavformat/avformat.h>
#include <libavcodec/avcodec.h>
#include <libswresample/swresample.h>
#include <libavutil/audio_fifo.h>
#include <libavutil/opt.h>
#include <string.h>
#include "TrongVeo-Cau.h"

static int mo(const char *p, AVFormatContext **f) { *f = NULL; av_log_set_level(AV_LOG_QUIET); int r = avformat_open_input(f, p, NULL, NULL); if (r < 0) return r; r = avformat_find_stream_info(*f, NULL); if (r < 0) avformat_close_input(f); return r; }
static void so(void *c, tv_cb cb, const char *k, double v) { char b[48]; int n = snprintf(b, sizeof b, "%.6g", v); if (v >= 1000 && v < 1e15) n = snprintf(b, sizeof b, "%.3f", v); cb(c, k, b, n); }
int tv_doc(const char *p, int bia, void *c, tv_cb cb) {
  AVFormatContext *f; int r = mo(p, &f); if (r < 0) return r; int a = av_find_best_stream(f, AVMEDIA_TYPE_AUDIO, -1, -1, NULL, 0); if (a < 0) { avformat_close_input(&f); return a; }
  AVDictionary *D[2] = {f->metadata, f->streams[a]->metadata}; for (int i = 0; i < 2; i++) { const AVDictionaryEntry *e = NULL; while ((e = av_dict_iterate(D[i], e))) cb(c, e->key, e->value, (int)strlen(e->value)); }
  AVCodecParameters *q = f->streams[a]->codecpar; const char *n = avcodec_get_name(q->codec_id); cb(c, "#ma", n, (int)strlen(n)); so(c, cb, "#sr", q->sample_rate); int b = q->bits_per_raw_sample; if (!b) b = av_get_bits_per_sample(q->codec_id); if (!b) b = q->bits_per_coded_sample; so(c, cb, "#bits", b);
  double d = f->duration > 0 ? f->duration / (double)AV_TIME_BASE : f->streams[a]->duration > 0 ? f->streams[a]->duration * av_q2d(f->streams[a]->time_base) : 0; so(c, cb, "#dai", d);
  if (bia) for (unsigned i = 0; i < f->nb_streams; i++) if (f->streams[i]->disposition & AV_DISPOSITION_ATTACHED_PIC) { AVPacket *k = &f->streams[i]->attached_pic; if (k->size > 0) { cb(c, "#bia", k->data, k->size); break; } }
  avformat_close_input(&f); return 0;
}
static int day(AVCodecContext *e, AVFrame *f, AVFormatContext *o, AVPacket *k) { int r = avcodec_send_frame(e, f); while (r >= 0) { r = avcodec_receive_packet(e, k); if (r == AVERROR(EAGAIN) || r == AVERROR_EOF) return 0; if (r < 0) return r; k->stream_index = 0; av_packet_rescale_ts(k, e->time_base, o->streams[0]->time_base); r = av_interleaved_write_frame(o, k); av_packet_unref(k); } return r; }
int tv_doi(const char *in, const char *out) {
  AVFormatContext *f = NULL, *o = NULL; AVCodecContext *d = NULL, *e = NULL; SwrContext *s = NULL; AVAudioFifo *q = NULL; AVFrame *v = av_frame_alloc(), *w = NULL; AVPacket *k = av_packet_alloc(), *z = av_packet_alloc(); int r, a, co = 0; int64_t pts = 0; const AVCodec *g;
  if ((r = mo(in, &f)) < 0) goto het; if ((r = a = av_find_best_stream(f, AVMEDIA_TYPE_AUDIO, -1, -1, &g, 0)) < 0) goto het;
  d = avcodec_alloc_context3(g); avcodec_parameters_to_context(d, f->streams[a]->codecpar); if ((r = avcodec_open2(d, g, NULL)) < 0) goto het;
  const AVCodec *h = avcodec_find_encoder(AV_CODEC_ID_FLAC); e = avcodec_alloc_context3(h); int hz = d->sample_rate > 192000 ? (d->sample_rate % 44100 ? 192000 : 176400) : d->sample_rate, sau = d->bits_per_raw_sample > 16 || (d->bits_per_raw_sample == 0 && (d->sample_fmt == AV_SAMPLE_FMT_S32 || d->sample_fmt == AV_SAMPLE_FMT_S32P)) || !strncmp(g->name, "dsd", 3);
  e->sample_rate = hz; e->sample_fmt = sau ? AV_SAMPLE_FMT_S32 : AV_SAMPLE_FMT_S16; if (sau) e->bits_per_raw_sample = 24; if (d->ch_layout.nb_channels > 2) av_channel_layout_default(&e->ch_layout, 2); else av_channel_layout_default(&e->ch_layout, d->ch_layout.nb_channels); if (d->ch_layout.order == AV_CHANNEL_ORDER_UNSPEC) av_channel_layout_default(&d->ch_layout, d->ch_layout.nb_channels); e->time_base = (AVRational){1, hz}; e->compression_level = 1;
  if ((r = avformat_alloc_output_context2(&o, NULL, "flac", out)) < 0) goto het; if (o->oformat->flags & AVFMT_GLOBALHEADER) e->flags |= AV_CODEC_FLAG_GLOBAL_HEADER; if ((r = avcodec_open2(e, h, NULL)) < 0) goto het;
  AVStream *t = avformat_new_stream(o, NULL); avcodec_parameters_from_context(t->codecpar, e); t->time_base = e->time_base; if ((r = avio_open(&o->pb, out, AVIO_FLAG_WRITE)) < 0 || (r = avformat_write_header(o, NULL)) < 0) goto het;
  if ((r = swr_alloc_set_opts2(&s, &e->ch_layout, e->sample_fmt, hz, &d->ch_layout, d->sample_fmt, d->sample_rate, 0, NULL)) < 0 || (r = swr_init(s)) < 0) goto het; q = av_audio_fifo_alloc(e->sample_fmt, e->ch_layout.nb_channels, 1 << 16); int N = e->frame_size > 0 ? e->frame_size : 4096;
  for (int xong = 0; !xong;) {
    r = av_read_frame(f, k); if (r < 0) { xong = 1; avcodec_send_packet(d, NULL); } else if (k->stream_index != a) { av_packet_unref(k); continue; } else { avcodec_send_packet(d, k); av_packet_unref(k); }
    for (;;) { r = avcodec_receive_frame(d, v); if (r < 0 && !(xong && r == AVERROR_EOF)) break; int cuoi = r < 0, m = (int)swr_get_out_samples(s, cuoi ? 0 : v->nb_samples); if (m > 0) { uint8_t *b[8] = {0}; av_samples_alloc(b, NULL, e->ch_layout.nb_channels, m, e->sample_fmt, 0); m = swr_convert(s, b, m, cuoi ? NULL : (const uint8_t **)v->extended_data, cuoi ? 0 : v->nb_samples); if (m > 0) { av_audio_fifo_write(q, (void **)b, m); co += m > 0; } av_freep(&b[0]); } if (cuoi) break; av_frame_unref(v); }
    while (av_audio_fifo_size(q) >= N || (xong && av_audio_fifo_size(q) > 0)) { int m = FFMIN(N, av_audio_fifo_size(q)); w = av_frame_alloc(); w->nb_samples = m; w->format = e->sample_fmt; w->sample_rate = hz; av_channel_layout_copy(&w->ch_layout, &e->ch_layout); av_frame_get_buffer(w, 0); av_audio_fifo_read(q, (void **)w->data, m); w->pts = pts; pts += m; r = day(e, w, o, z); av_frame_free(&w); if (r < 0) goto het; }
  } r = day(e, NULL, o, z); if (r >= 0) r = av_write_trailer(o); if (r >= 0 && !co) r = AVERROR_INVALIDDATA; if (r > 0) r = 0;
het: if (o) { avio_closep(&o->pb); avformat_free_context(o); } if (q) av_audio_fifo_free(q); swr_free(&s); avcodec_free_context(&d); avcodec_free_context(&e); if (f) avformat_close_input(&f); av_frame_free(&v); av_packet_free(&k); av_packet_free(&z); return r;
}
