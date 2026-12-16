#!/usr/bin/env bash
# Esegue il modulo di controllo RLI dell'Agenzia delle Entrate (lo stesso usato da Desktop Telematico,
# classe it.finanze.entrate.sco.main.MRLI12 di controlliXMLREG2012.jar) sui file XML indicati.
# Uso: scripts/controllo-rli-ade/controlla.sh file1.xml [file2.xml ...]
#   Per i file dei test: RLI_DUMP=/tmp/rli RLI_OGGI=$(date +%F) npx vitest run tests/rli.test.ts
# Serve Java (11+) e l'accesso a jws.agenziaentrate.it. Per ogni file scrive <file>.dgn: le righe che
# iniziano con 1 sono i diagnostici (codice a 4 cifre dopo il CF e la gravità, testo in RLI12_descrizioni.res),
# la riga 9 riporta documenti elaborati/corretti. I jar ufficiali non vengono salvati nel repository.
set -euo pipefail
DIR=${RLI_ADE_DIR:-/tmp/rli-ade}
QUI=$(cd "$(dirname "$0")" && pwd)
B=https://jws.agenziaentrate.it/jws/registro/2012/
JARS="RLI12/RLIdom.jar controlliXMLREG2012.jar XMLConverter.jar XMLConverterREG.jar XMLConverter_PropertiesREG2012.jar ../../Supporto.jar rli-tax-1.0.jar xmlbeans-2.3.0.jar jdom.jar"
mkdir -p "$DIR/jar" "$DIR/stub"
for j in $JARS; do
  n=$(basename "$j")
  if [ ! -s "$DIR/jar/$n" ]; then
    curl -fsS -o "$DIR/jar/$n" "$B$j"
    # firme tolte solo nella copia locale: servono per sostituire EsitoService (vedi sotto)
    zip -q -d "$DIR/jar/$n" 'META-INF/*.SF' 'META-INF/*.RSA' 'META-INF/*.DSA' >/dev/null 2>&1 || true
  fi
done
CP=$(ls "$DIR"/jar/*.jar | tr '\n' ':')
# EsitoService originale usa classi che sono solo in Desktop Telematico: la versione qui stampa gli errori di schema.
javac -nowarn -cp "$CP" -d "$DIR/stub" "$QUI/EsitoService.java" 2>/dev/null
rc=0
for f in "$@"; do
  dgn="${f%.xml}.dgn"
  java -Djava.awt.headless=true -cp "$DIR/stub:$CP" it.finanze.entrate.sco.main.MRLI12 "$f" "$dgn" > "${f%.xml}.log" 2>&1 || true
  errori=$(grep -c '^1' "$dgn" 2>/dev/null || true)
  echo "$f: $( [ "${errori:-0}" = 0 ] && echo OK || echo "$errori diagnostici" )"
  grep '^1' "$dgn" 2>/dev/null || true
  grep '^XSD' "${f%.xml}.log" || true
  [ "${errori:-0}" = 0 ] || rc=1
done
exit $rc
