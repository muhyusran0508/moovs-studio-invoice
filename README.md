# Invoice MOOVS Studio

Pembuat invoice merchandise MOOVS Studio. Aplikasinya satu berkas `index.html`. Datanya bisa dicatat di Google Sheets lewat `spreadsheet/Kode.gs`.

- Tanpa spreadsheet, nomor invoice, draf, dan rekening hanya tersimpan di browser perangkat yang dipakai.
- Dengan spreadsheet, semua perangkat memakai satu urutan nomor, dan setiap invoice tercatat di tab Invoice dan Rincian.
- Jangan menulis rekening, data pelanggan, alamat web app, atau kode akses di repo ini, karena repo ini publik.

## Memasang spreadsheet (sekali, oleh pemilik spreadsheet)

1. Buka spreadsheet, lalu pilih **Ekstensi > Apps Script**. Hapus isi yang ada, tempel seluruh isi `spreadsheet/Kode.gs`, lalu simpan.
2. Muat ulang spreadsheet. Pilih menu **Invoice MOOVS > Lihat kode akses**, izinkan aksesnya, pilih menu itu sekali lagi kalau kodenya belum muncul, lalu salin kodenya.
3. Di Apps Script, pilih **Deploy > New deployment > Web app**. Isi *Execute as* dengan **Me** dan *Who has access* dengan **Anyone**, lalu salin alamat yang diakhiri `/exec`.
4. Di aplikasi invoice, buka bagian **Spreadsheet**, isi alamat dan kode akses, lalu tekan **Sambungkan**.
5. Tekan **Salin tautan untuk staf** dan kirim ke staf. Mereka cukup membukanya sekali di setiap perangkat.

*Anyone* berarti siapa pun bisa memanggil alamat itu, tetapi permintaan tanpa kode akses ditolak. Spreadsheetnya sendiri tetap privat. Kalau tautan staf bocor, pilih **Invoice MOOVS > Ganti kode akses**, lalu kirim tautan baru.

Setelah mengubah `Kode.gs`, pilih **Deploy > Manage deployments > Edit > New version** supaya alamatnya tetap sama.

## Yang perlu diketahui

- Saat pertama tersambung, invoice lama di browser itu dipindahkan ke spreadsheet dengan nomor aslinya.
- Kalau internet putus saat menyimpan, PDF tidak dibuat dan isian tetap ada. Tekan tombolnya lagi setelah internet kembali.
- Harga di tab Daftar Harga terisi otomatis saat nama barangnya dipilih.
