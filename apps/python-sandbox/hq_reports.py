"""Small, dependency-free report writers for the AI HQ Python sandbox."""
from html import escape
from math import isfinite
from zipfile import ZipFile, ZIP_STORED


def write_xlsx(path, rows):
    """Write one worksheet from rows of strings, booleans, numbers or None."""
    sheet = []
    for index, row in enumerate(rows, 1):
        cells = []
        for col, value in enumerate(row, 1):
            if value is None:
                continue
            column = ""
            while col:
                col, digit = divmod(col - 1, 26)
                column = chr(65 + digit) + column
            address = f'r="{column}{index}"'
            if isinstance(value, bool):
                cells.append(f'<c {address} t="b"><v>{int(value)}</v></c>')
            elif isinstance(value, (float, int)) and isfinite(value):
                cells.append(f'<c {address}><v>{value}</v></c>')
            else:
                text = escape(str(value))
                cells.append(f'<c {address} t="inlineStr"><is><t xml:space="preserve">{text}</t></is></c>')
        sheet.append(f'<row r="{index}">{"".join(cells)}</row>')
    office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    package = "http://schemas.openxmlformats.org/package/2006/relationships"
    spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    workbook = "application/vnd.openxmlformats-officedocument.spreadsheetml"
    with ZipFile(path, "w", compression=ZIP_STORED) as book:
        book.writestr("[Content_Types].xml", f'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="{workbook}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="{workbook}.worksheet+xml"/></Types>')
        book.writestr("_rels/.rels", f'<Relationships xmlns="{package}"><Relationship Id="rId1" Type="{office}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        book.writestr("xl/workbook.xml", f'<workbook xmlns="{spreadsheet}" xmlns:r="{office}"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>')
        book.writestr("xl/_rels/workbook.xml.rels", f'<Relationships xmlns="{package}"><Relationship Id="rId1" Type="{office}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        book.writestr("xl/worksheets/sheet1.xml", f'<worksheet xmlns="{spreadsheet}"><sheetData>{"".join(sheet)}</sheetData></worksheet>')


def bar_chart(path, labels, values, title=""):
    """Write a labeled SVG bar chart. Negative values extend left of zero."""
    pairs = [(str(label), float(value)) for label, value in zip(labels, values, strict=True)]
    if not pairs or not all(isfinite(v) for _, v in pairs):
        raise ValueError("Supply labels and finite numeric values")
    low = min(0, min(v for _, v in pairs))
    high = max(0, max(v for _, v in pairs))
    scale = 430 / (high - low or 1)
    zero = 190 - low * scale
    height = 78 + 34 * len(pairs)
    lines = [f'<svg xmlns="http://www.w3.org/2000/svg" width="720" height="{height}" viewBox="0 0 720 {height}" font-family="sans-serif"><title>{escape(title)}</title><rect width="100%" height="100%" fill="white"/><text x="18" y="32" font-size="20">{escape(title)}</text>']
    for i, (label, value) in enumerate(pairs):
        y = 53 + 34 * i
        end = zero + value * scale
        lines.append(f'<text x="18" y="{y+16}">{escape(label)}</text><rect x="{min(zero,end):.2f}" y="{y}" width="{abs(end-zero):.2f}" height="21" fill="#32705e"/><text x="638" y="{y+16}">{value:g}</text>')
    with open(path, "w", encoding="utf-8") as out:
        out.write("".join(lines) + "</svg>")
