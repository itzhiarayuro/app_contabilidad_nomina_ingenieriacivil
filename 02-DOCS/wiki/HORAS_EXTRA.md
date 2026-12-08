# Tabla normativa de recargos y horas extras (vigencias 2025–2027)

> [!IMPORTANT]
> Esta tabla refleja la tarifa **legal progresiva** vigente según la Ley 2101 de 2021 y la Ley 2466 de 2025 (recargo nocturno desde las **7:00 p. m.** a partir del 25 de diciembre de 2025; recargo dominical/festivo progresivo: **80%** hasta 30-jun-2026, **90%** del 01-jul-2026 al 30-jun-2027 y **100%** desde 01-jul-2027).
>
> Cualquier acuerdo extralegal o anticipado (por ejemplo pagar **90%** antes del 1 de julio de 2026) debe registrarse aparte como regla pactada (`laborRule`), sin mezclarse con la regla legal.

## Factores aplicables según modalidad salarial

- **Salario mensual fijo (`salaryCoversRestOrdinary = true`):** las horas ordinarias trabajadas en domingo o festivo ya tienen la unidad base (`1,00`) incluida en el sueldo mensual; por eso **solo se paga el recargo adicional** (`0,80 / 0,90 / 1,00` diurno y `1,15 / 1,25 / 1,35` nocturno) para evitar pago doble de la base.
- **Pago por hora/día sin base incluida (`salaryCoversRestOrdinary = false`):** las horas ordinarias en domingo o festivo se pagan con el **factor total** (`1,80 / 1,90 / 2,00` diurno y `2,15 / 2,25 / 2,35` nocturno).
- **Horas extra en domingo o festivo:** nunca están cubiertas por el salario mensual, por lo que **siempre usan el factor total** (`2,05 / 2,15 / 2,25` diurna y `2,55 / 2,65 / 2,75` nocturna).

| Tipo de hora / recargo | Horario / Condición | Vigencia ≤ 2026-06-30 (80% dom/fest)<br>Adicional / Total | Vigencia 2026-07-01 a 2027-06-30 (90% dom/fest)<br>Adicional / Total | Vigencia ≥ 2027-07-01 (100% dom/fest)<br>Adicional / Total |
| :--- | :--- | :---: | :---: | :---: |
| 1. Hora ordinaria diurna | Dentro de jornada (6:00 a. m. – 7:00 p. m.) | 0% (`1,00`) | 0% (`1,00`) | 0% (`1,00`) |
| 2. Recargo nocturno ordinario | Dentro de jornada (7:00 p. m. – 6:00 a. m.) | +35% (`0,35` / `1,35`) | +35% (`0,35` / `1,35`) | +35% (`0,35` / `1,35`) |
| 3. Hora extra diurna (HED) | Excede jornada (6:00 a. m. – 7:00 p. m.) | +25% (`1,25`) | +25% (`1,25`) | +25% (`1,25`) |
| 4. Hora extra nocturna (HEN) | Excede jornada (7:00 p. m. – 6:00 a. m.) | +75% (`1,75`) | +75% (`1,75`) | +75% (`1,75`) |
| 5. Hora dominical o festiva diurna | Jornada en descanso obligatorio (6:00 a. m. – 7:00 p. m.) | +80% (`0,80` / `1,80`) | +90% (`0,90` / `1,90`) | +100% (`1,00` / `2,00`) |
| 6. Hora dominical o festiva nocturna | Jornada en descanso obligatorio (7:00 p. m. – 6:00 a. m.) | +115% (`1,15` / `2,15`) | +125% (`1,25` / `2,25`) | +135% (`1,35` / `2,35`) |
| 7. Hora extra diurna dominical o festiva | Excede jornada en festivo/domingo (6:00 a. m. – 7:00 p. m.) | +105% (`2,05`) | +115% (`2,15`) | +125% (`2,25`) |
| 8. Hora extra nocturna dominical o festiva | Excede jornada en festivo/domingo (7:00 p. m. – 6:00 a. m.) | +155% (`2,55`) | +165% (`2,65`) | +175% (`2,75`) |
