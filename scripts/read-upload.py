"""Read a single uploaded OOXML workbook from stdin; never execute formulas."""
import io
import json
import posixpath
import sys
import zipfile
import xml.etree.ElementTree as ET

ns = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
data = sys.stdin.buffer.read(6_000_001)
if len(data) > 6_000_000:
    raise ValueError('Archivo demasiado grande')
with zipfile.ZipFile(io.BytesIO(data)) as archive:
    if sum(info.file_size for info in archive.infolist()) > 40_000_000:
        raise ValueError('Libro expandido demasiado grande')
    strings = []
    if 'xl/sharedStrings.xml' in archive.namelist():
        strings = [''.join(item.itertext()) for item in ET.fromstring(archive.read('xl/sharedStrings.xml')).findall('s:si', ns)]
    rels = {item.get('Id'): item.get('Target') for item in ET.fromstring(archive.read('xl/_rels/workbook.xml.rels'))}
    book = ET.fromstring(archive.read('xl/workbook.xml'))
    properties = book.find('s:workbookPr', ns)
    if properties is not None and properties.get('date1904') in ('1', 'true'):
        raise ValueError('El libro usa fechas 1904; convierte a formato estándar')
    sheets = []
    for sheet in book.findall('s:sheets/s:sheet', ns):
        target = rels[sheet.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')]
        target = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/' + target)
        cells = {}
        for cell in ET.fromstring(archive.read(target)).findall('s:sheetData/s:row/s:c', ns):
            node = cell.find('s:v', ns)
            value = node.text if node is not None else None
            if cell.get('t') == 's' and value is not None:
                value = strings[int(value)]
            elif cell.get('t') == 'inlineStr':
                value = ''.join(cell.find('s:is', ns).itertext())
            elif value is not None and cell.get('t') not in ('str', 'e'):
                value = float(value)
            formula = cell.find('s:f', ns)
            cells[cell.get('r')] = {'value': value, 'formula': formula.text if formula is not None else None, 'error': cell.get('t') == 'e'}
        sheets.append({'name': sheet.get('name'), 'cells': cells})
    print(json.dumps({'sheets': sheets}, ensure_ascii=False))
