"""Read public OOXML formats locally. Output private JSON to the caller, never Git."""
import hashlib
import json
import posixpath
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

NS = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'


def extract(directory):
    result = {'name': None, 'sources': [], 'sheets': [], 'documents': []}
    books = sorted(Path(directory).glob('*.xlsx'))
    if len(books) != 1:
        raise ValueError('La carpeta debe contener exactamente un Excel del caso')
    for path in books + sorted(Path(directory).glob('*.docx')):
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        source_id = digest[:20]
        result['sources'].append({'id': source_id, 'name': path.name, 'sha256': digest, 'format': path.suffix})
        with zipfile.ZipFile(path) as archive:
            if path.suffix == '.docx':
                tree = ET.fromstring(archive.read('word/document.xml'))
                paragraphs = [''.join(p.itertext()) for p in tree.findall('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p')]
                result['documents'].append({'sourceId': source_id, 'name': path.name, 'paragraphs': [p for p in paragraphs if p.strip()]})
                continue
            strings = []
            if 'xl/sharedStrings.xml' in archive.namelist():
                strings = [''.join(node.itertext()) for node in ET.fromstring(archive.read('xl/sharedStrings.xml')).findall('s:si', NS)]
            relationships = {node.get('Id'): node.get('Target') for node in ET.fromstring(archive.read('xl/_rels/workbook.xml.rels'))}
            workbook = ET.fromstring(archive.read('xl/workbook.xml'))
            if workbook.find('s:workbookPr', NS) is not None and workbook.find('s:workbookPr', NS).get('date1904') in ('1', 'true'):
                raise ValueError('El formato de fechas 1904 requiere una conversión explícita')
            for sheet in workbook.findall('s:sheets/s:sheet', NS):
                target = relationships[sheet.get(R)]
                target = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/' + target)
                tree = ET.fromstring(archive.read(target))
                cells = {}
                for cell in tree.findall('s:sheetData/s:row/s:c', NS):
                    value_node = cell.find('s:v', NS)
                    value = value_node.text if value_node is not None else None
                    if cell.get('t') == 's' and value is not None:
                        value = strings[int(value)]
                    elif cell.get('t') == 'inlineStr':
                        value = ''.join(cell.find('s:is', NS).itertext())
                    elif value is not None and cell.get('t') not in ('str', 'e'):
                        value = float(value)
                    formula = cell.find('s:f', NS)
                    cells[cell.get('r')] = {'value': value, 'formula': None if formula is None else formula.text or '[fórmula compartida]'}
                if result['name'] is None and isinstance(cells.get('B2', {}).get('value'), str):
                    result['name'] = cells['B2']['value']
                result['sheets'].append({'name': sheet.get('name'), 'sourceId': source_id, 'cells': cells})
    return result


if __name__ == '__main__':
    print(json.dumps(extract(sys.argv[1]), ensure_ascii=False))
