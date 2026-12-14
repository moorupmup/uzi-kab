# Проверка правок протоколов от 14 декабря 2026 года

Новые формы выбираются через вид исследования. «Создать на основе» наследует форму источника. Признак вывода предупреждения зависит от создания записи и сохраняется отдельно от снимка формы.

## Изменения

- В brooho 1, ревизия 7, устранено скрытие измерений слева для 673 и 674 и справа для 1053 и 1054. В исходной разметке родитель display9 скрывал левый раздел целиком при 676 справа. Теперь 676 скрывает измерения только своей стороны. Добавлены два списка контуров поджелудочной железы.
- В ginekol 11, ревизия 1, добавлены месяцы менопаузы, толщина шейки, единица размера полости и два признака контуров эндометрия. Дополнения предшествуют заключению. Объём при 60 × 40 × 50 мм составляет 62,76 см³.
- В истории редактор запрашивает записи по идентификатору пациента, исключает текущую запись и повторно проверяет принадлежность открытого документа. Перенос фрагментов выполняет врач.
- Для комплекта предупреждение выводится после последнего непустого заключения среди новых исследований. У старых записей и при пустом заключении оно отсутствует.

## Где внесены правки

- Описание и версии форм — src/form-revisions.json, src/formRevisions.ts, src/types.ts, src-tauri/src/form_revisions.rs, src-tauri/src/catalog_settings.rs.
- Редактор — src/views/StudyEditor.vue, src/components/PatientHistory.vue, src/components/StructuredFields.vue, src/components/GroupedSelect.vue, src/editor-conditions.ts, src/editorLayout.ts, src/calculations.ts, src/style.css.
- Сохранение и печать — src-tauri/src/repository.rs, src/legacy.ts, src/components/ProtocolClosing.vue, src/components/ProtocolDocument.vue, src/views/BundleView.vue.
- Тесты — src/calculations.test.ts, src/editor-conditions.test.ts, src/groupedSelect.test.ts, src-tauri/src/catalog_settings.rs, tools/form-browser.mjs, tools/check-abdominal-form.mjs, tools/check-doctor-feedback.mjs.

## Проверки

- npm test — 64 теста, включая 81 сочетание положений почек, независимость признаков, уточнения и печать измерений.
- cargo test --manifest-path src-tauri/Cargo.toml -- --test-threads=1 — 59 тестов, включая сохранение в тестовой базе, архив без снимка и копирование.
- npm run build — проверка типов и сборка интерфейса.
- node tools/check-doctor-feedback.mjs — Edge с тестовыми ответами приложения. Проверены ширины 960 и 1440, Enter и Shift+Enter, границы 0 и 11, недопустимые −1 и 12, очистка и восстановление размера, сохранение, история двух однофамильцев с разными ID, переключение, ошибка, пустой список, Esc, позиция курсора и прокрутка, предпросмотр комплекта. Печать проверена в PDF A4. Системный буфер обмена, физический принтер и рабочая база не использовались.

[История](history.png) · [Левая почка](kidney-l-960.png) · [Гинекология 960](form-960.png) · [Гинекология 1440](form-1440.png) · [Предпросмотр](preview-1.png)

[PDF гинекологии](print-1.pdf) · [PDF брюшной полости](print-2.pdf) · [PDF щитовидной железы](print-3.pdf)
Проверка node tools/check-abdominal-form.mjs прошла для новой формы, справочника, сохранения, печати и прежних снимков.
