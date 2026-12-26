package vn.trongveo.app;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;

/** Cho màn hình xe đọc ảnh bìa: content://vn.trongveo.app.bia/<mã bài>. Chỉ đọc, chỉ ảnh bìa đã thu nhỏ. */
public final class Bia extends ContentProvider {
    @Override public boolean onCreate() { return true; }
    @Override public ParcelFileDescriptor openFile(Uri u, String m) throws FileNotFoundException {
        String k = u.getLastPathSegment(); if (!"r".equals(m) || k == null || !k.matches("[0-9a-f]{20}")) throw new FileNotFoundException();
        try { Cau.khoiDong(getContext()); if (Kho.bia(getContext(), k) == null) throw new FileNotFoundException(); return ParcelFileDescriptor.open(new File(new File(getContext().getCacheDir(), "bia"), k), ParcelFileDescriptor.MODE_READ_ONLY); } catch (FileNotFoundException e) { throw e; } catch (Exception e) { throw new FileNotFoundException(); }
    }
    @Override public String getType(Uri u) { return "image/jpeg"; }
    @Override public Cursor query(Uri u, String[] a, String b, String[] c, String d) { return null; } @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String a, String[] b) { return 0; } @Override public int update(Uri u, ContentValues v, String a, String[] b) { return 0; }
}
