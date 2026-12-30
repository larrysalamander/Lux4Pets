-- Lux4Pets: tabulky pro účty. Jednou spustit v phpMyAdmin (vybrat databázi, záložka Import).

CREATE TABLE ucty (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  otisk CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,  -- otisk e-mailu, podle něj se hlídá sleva
  heslo VARCHAR(255) NOT NULL,                                           -- jen otisk hesla, heslo samo nikde není
  jmeno VARCHAR(80) NOT NULL,
  prijmeni VARCHAR(80) NOT NULL,
  narozeniny DATE NULL,
  zvire ENUM('pes','kocka','oba') NULL,
  potvrzeno DATETIME NOT NULL,
  naposledy DATETIME NOT NULL,
  upozorneno DATETIME NULL,                                              -- kdy odešlo varování před smazáním
  KEY (naposledy)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- registrace čekající na potvrzení e-mailu; účet vznikne až klepnutím na odkaz
CREATE TABLE registrace (
  otisk CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  email VARCHAR(254) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  heslo VARCHAR(255) NOT NULL,
  udaje TEXT NOT NULL,
  vytvoreno DATETIME NOT NULL,
  konec DATETIME NOT NULL,
  KEY (email), KEY (konec)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE prihlaseni (
  otisk CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  ucet INT UNSIGNED NOT NULL,
  konec DATETIME NOT NULL,
  KEY (konec),
  FOREIGN KEY (ucet) REFERENCES ucty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- odkazy pro nové heslo
CREATE TABLE obnovy (
  otisk CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  ucet INT UNSIGNED NOT NULL,
  konec DATETIME NOT NULL,
  KEY (konec),
  FOREIGN KEY (ucet) REFERENCES ucty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- historie souhlasů: každá změna je nový řádek, platí ten poslední
CREATE TABLE souhlasy (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ucet INT UNSIGNED NOT NULL,
  druh ENUM('novinky','mereni') NOT NULL,
  ano TINYINT(1) NOT NULL,
  kdy DATETIME NOT NULL,
  zneni CHAR(10) NOT NULL,
  KEY (ucet, druh, id),
  FOREIGN KEY (ucet) REFERENCES ucty (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- využité slevy: jen otisk e-mailu, aby slevu nešlo získat znovu smazáním a založením účtu
CREATE TABLE slevy (
  otisk CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  objednavka VARCHAR(40) NOT NULL,
  kdy DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- počítadla pokusů proti hádání hesel a zahlcení; místo IP adresy a e-mailu jen jejich otisk
CREATE TABLE pokusy (
  klic CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  pocet INT UNSIGNED NOT NULL,
  konec DATETIME NOT NULL,
  KEY (konec)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
