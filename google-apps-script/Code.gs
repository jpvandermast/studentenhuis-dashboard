/**
 * Huize Simba — Google Apps Script voor automatische maandafsluiting in Google Sheets
 *
 * INSTELLEN (eenmalig, duurt ca. 2 minuten):
 * 1. Maak een nieuwe Google Sheet (bijv. "Huize Simba - Turflijst").
 * 2. Klik in het menu op: Extensies -> Apps Script.
 * 3. Verwijder de standaardcode en plak dit hele bestand.
 * 4. Verander hieronder 'KIES-HIER-EEN-GEHEIM-WOORD' in een zelfbedacht wachtwoord
 *    (zet precies datzelfde wachtwoord in Vercel bij GOOGLE_SHEET_WEBHOOK_SECRET).
 * 5. Klik op Opslaan (diskette-icoon).
 * 6. Klik rechtsboven op: Implementeren -> Nieuwe implementatie.
 *    - Type: Web-app
 *    - Uitvoeren als: Ik
 *    - Wie heeft toegang: Iedereen
 *    - Klik op Implementeren en geef toestemming aan je Google-account.
 * 7. Kopieer de Web-app-URL (eindigt op /exec) en zet die in Vercel bij
 *    GOOGLE_SHEET_WEBHOOK_URL.
 */

var WEBHOOK_SECRET = 'KIES-HIER-EEN-GEHEIM-WOORD';

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);

    if (WEBHOOK_SECRET && payload.secret !== WEBHOOK_SECRET) {
      return jsonResponse({ ok: false, error: 'Ongeldige webhook-sleutel.' });
    }

    var maandSleutel = String(payload.maand_sleutel || '');
    if (!maandSleutel) {
      return jsonResponse({ ok: false, error: 'maand_sleutel ontbreekt.' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var written = updateMaandoverzichtSheet(ss, payload);
    updateMaandtotalenSheet(ss, payload);

    return jsonResponse({
      ok: true,
      maand_sleutel: maandSleutel,
      rows_written: written
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function updateMaandoverzichtSheet(ss, payload) {
  var sheetName = 'Maandoverzicht';
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  // Standaard kolommen + dynamische productkolommen
  var baseHeaders = ['Maand', 'Huisgenoot'];
  var tailHeaders = ['Totaal stuks', 'Totaal bedrag (€)', 'Bijgewerkt op'];

  var existingHeaders = [];
  if (sheet.getLastRow() >= 1 && sheet.getLastColumn() >= 1) {
    existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  }

  // Verzamel alle productkolommen (bestaand + nieuw)
  var productCols = [];
  if (existingHeaders.length >= 5) {
    for (var i = 2; i < existingHeaders.length - 3; i++) {
      if (existingHeaders[i] && productCols.indexOf(existingHeaders[i]) === -1) {
        productCols.push(existingHeaders[i]);
      }
    }
  }
  var incomingProducts = payload.product_namen || [];
  for (var p = 0; p < incomingProducts.length; p++) {
    if (incomingProducts[p] && productCols.indexOf(incomingProducts[p]) === -1) {
      productCols.push(incomingProducts[p]);
    }
  }
  if (productCols.length === 0) {
    productCols = ['Bier', 'Apple Bandit'];
  }

  var newHeaders = baseHeaders.concat(productCols).concat(tailHeaders);

  // Als er nieuwe productkolommen bij kwamen, herschik bestaande rijen netjes
  var preservedRows = [];
  if (sheet.getLastRow() >= 2) {
    var oldData = sheet.getRange(2, 1, sheet.getLastRow() - 1, existingHeaders.length).getValues();
    for (var r = 0; r < oldData.length; r++) {
      var rowMonth = String(oldData[r][0] || '');
      // Sla regels van dezelfde maand over (idempotent bij opnieuw bijwerken!)
      if (rowMonth === payload.maand_sleutel) continue;

      var rowMap = {};
      for (var c = 0; c < existingHeaders.length; c++) {
        rowMap[existingHeaders[c]] = oldData[r][c];
      }
      var rebuilt = newHeaders.map(function (h) {
        return rowMap[h] !== undefined ? rowMap[h] : 0;
      });
      preservedRows.push(rebuilt);
    }
  }

  var timestamp = Utilities.formatDate(new Date(), 'Europe/Amsterdam', 'yyyy-MM-dd HH:mm');
  var newRows = [];
  var regels = payload.regels || [];
  for (var idx = 0; idx < regels.length; idx++) {
    var reg = regels[idx];
    var prodCountMap = {};
    var pp = reg.per_product || [];
    for (var j = 0; j < pp.length; j++) {
      prodCountMap[pp[j].product_naam] = Number(pp[j].aantal || 0);
    }

    var row = [payload.maand_sleutel, reg.huisgenoot_naam];
    for (var pc = 0; pc < productCols.length; pc++) {
      row.push(prodCountMap[productCols[pc]] || 0);
    }
    row.push(Number(reg.totaal_aantal || 0));
    row.push(Number(reg.totaal_centen || 0) / 100);
    row.push(timestamp);
    newRows.push(row);
  }

  var allRows = [newHeaders].concat(preservedRows).concat(newRows);
  sheet.clearContents();
  sheet.getRange(1, 1, allRows.length, newHeaders.length).setValues(allRows);

  // Opmaak kopregel en valutakolom
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, newHeaders.length).setFontWeight('bold');
  var euroCol = newHeaders.length - 1;
  if (allRows.length > 1) {
    sheet.getRange(2, euroCol, allRows.length - 1, 1).setNumberFormat('€ #,##0.00');
  }

  return newRows.length;
}

function updateMaandtotalenSheet(ss, payload) {
  var sheetName = 'Maandtotalen';
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  var headers = ['Maand', 'Omschrijving', 'Totaal stuks', 'Totaal bedrag (€)', 'Afgesloten op'];
  var preserved = [];
  if (sheet.getLastRow() >= 2) {
    var oldData = sheet.getRange(2, 1, sheet.getLastRow() - 1, Math.min(5, sheet.getLastColumn())).getValues();
    for (var r = 0; r < oldData.length; r++) {
      if (String(oldData[r][0] || '') === payload.maand_sleutel) continue;
      preserved.push(oldData[r]);
    }
  }

  var label = (payload.maand_naam || '') + ' ' + (payload.jaar || '');
  var timestamp = Utilities.formatDate(new Date(), 'Europe/Amsterdam', 'yyyy-MM-dd HH:mm');
  preserved.push([
    payload.maand_sleutel,
    label,
    Number(payload.totaal_aantal || 0),
    Number(payload.totaal_centen || 0) / 100,
    timestamp
  ]);

  var allRows = [headers].concat(preserved);
  sheet.clearContents();
  sheet.getRange(1, 1, allRows.length, headers.length).setValues(allRows);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  if (allRows.length > 1) {
    sheet.getRange(2, 4, allRows.length - 1, 1).setNumberFormat('€ #,##0.00');
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
