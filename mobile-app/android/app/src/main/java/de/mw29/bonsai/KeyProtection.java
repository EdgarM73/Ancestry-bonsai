package de.mw29.bonsai;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Verschlüsselt kurze Texte mit einem Schlüssel, der den Schlüsselspeicher von Android nie verlässt. */
final class KeyProtection {

    private static final String STORE = "AndroidKeyStore";
    private static final String ALIAS = "geraeteabgleich";
    private static final String CIPHER = "AES/GCM/NoPadding";
    private static final int NONCE_BYTES = 12;
    private static final int TAG_BITS = 128;

    private KeyProtection() {}

    static String protect(String text) throws GeneralSecurityException, IOException {
        SecretKey key = find();
        Cipher cipher = Cipher.getInstance(CIPHER);
        cipher.init(Cipher.ENCRYPT_MODE, key == null ? create() : key);
        byte[] nonce = cipher.getIV();
        byte[] sealed = cipher.doFinal(text.getBytes(StandardCharsets.UTF_8));
        byte[] result = new byte[nonce.length + sealed.length];
        System.arraycopy(nonce, 0, result, 0, nonce.length);
        System.arraycopy(sealed, 0, result, nonce.length, sealed.length);
        return Base64.encodeToString(result, Base64.NO_WRAP);
    }

    static String reveal(String text) throws GeneralSecurityException, IOException {
        SecretKey key = find();
        if (key == null) throw new GeneralSecurityException("Der Schlüssel fehlt.");
        byte[] content = Base64.decode(text, Base64.NO_WRAP);
        if (content.length <= NONCE_BYTES) throw new GeneralSecurityException("Der Inhalt ist unvollständig.");
        Cipher cipher = Cipher.getInstance(CIPHER);
        cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, content, 0, NONCE_BYTES));
        return new String(cipher.doFinal(content, NONCE_BYTES, content.length - NONCE_BYTES), StandardCharsets.UTF_8);
    }

    private static SecretKey find() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance(STORE);
        store.load(null);
        return (SecretKey) store.getKey(ALIAS, null);
    }

    private static SecretKey create() throws GeneralSecurityException {
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        generator.init(
            new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return generator.generateKey();
    }
}
