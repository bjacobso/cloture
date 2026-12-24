use forma_rune::{App, Kind};
use rune::{
    AppSpec, Cx, El, TextEdit, col, row, text, text_input,
    tok::{self, type_},
};
use std::path::{Path, PathBuf};

struct State {
    app: App,
    edit: TextEdit,
    error: Option<String>,
}

impl State {
    fn load(path: &Path) -> Self {
        let app = App::load(path).unwrap_or_else(|e| panic!("{e:#}"));
        let mut state = Self {
            app,
            edit: TextEdit::default(),
            error: None,
        };
        state.sync();
        state
    }
    fn sync(&mut self) {
        let value = self
            .app
            .widgets
            .iter()
            .find(|w| w.kind == Kind::Field)
            .map_or("", |w| w.value.as_str());
        if self.edit.text != value {
            self.edit = TextEdit::new(value);
        }
    }
    fn send(&mut self, key: &str, value: &str) {
        self.error = self.app.dispatch(key, value).err().map(|e| e.to_string());
        self.sync();
    }
}

fn view(s: &State, _: &mut Cx<State>) -> El {
    let t = tok::theme(false);
    let accent = tok::accent(0, false);
    let mut root = col()
        .w_full()
        .h_full()
        .px(24.0)
        .py(24.0)
        .gap(12.0)
        .fill(t.bg);
    for w in &s.app.widgets {
        let key = w.key.clone();
        let child = match w.kind {
            Kind::Heading => text(w.label.clone()).font(type_::TITLE).color(t.text),
            Kind::Field => text_input(&s.edit, type_::BODY)
                .single_line()
                .placeholder(w.label.clone(), t.text_secondary)
                .color(t.text)
                .w_full()
                .h(40.0)
                .px(12.0)
                .py(11.0)
                .fill(t.card)
                .radius(9.0)
                .border(1.0, t.card_border)
                .focus_border(accent)
                .on_edit(|s: &mut State| &mut s.edit)
                .on_input_change(move |s: &mut State, _| s.send(&key, &s.edit.text.to_string())),
            Kind::Toggle => row()
                .role("checkbox")
                .checked(w.active)
                .focusable(true)
                .w_full()
                .h(44.0)
                .center_y()
                .px(12.0)
                .gap(10.0)
                .radius(9.0)
                .fill(t.card)
                .border(1.0, if w.active { accent } else { t.card_border })
                .child(
                    text(if w.active { "✓" } else { "○" })
                        .font(type_::TITLE)
                        .color(accent),
                )
                .child(text(w.label.clone()).font(type_::BODY).color(t.text))
                .on_press(move |s: &mut State| s.send(&key, "")),
        };
        root = root.child(child.key(w.key.clone()).label(w.label.clone()));
    }
    if let Some(error) = &s.error {
        root = root.child(text(error.clone()).color(t.text));
    }
    root
}

fn main() {
    rune::run(AppSpec::new(
        "Forma",
        (400.0, 320.0),
        || {
            let path = std::env::var_os("FORMA_APP")
                .map(PathBuf::from)
                .unwrap_or_else(|| Path::new(env!("CARGO_MANIFEST_DIR")).join("../ui/tasks.lisp"));
            State::load(&path)
        },
        view,
    ));
}

#[cfg(test)]
mod tests {
    use super::*;
    use rune::{Env, Key, KeyEvent, Mods, Runtime};

    fn click(rt: &mut Runtime<State>, key: &str) {
        let (x, y) = rt.find(key).unwrap();
        rt.pointer_down(x, y);
        rt.pointer_up(x, y);
        rt.frame(0.016);
    }

    #[test]
    fn rune_input() {
        let mut rt = Runtime::new(
            State::load(Path::new("../ui/tasks.lisp")),
            view,
            (400., 320.),
            Env {
                system_dark: false,
                scale: 1.,
            },
        );
        rt.frame(0.);
        assert!(rt.find("pack").is_some());
        click(&mut rt, "search");
        rt.key(KeyEvent {
            key: Key::Text("rain".into()),
            mods: Mods::default(),
        });
        rt.frame(0.016);
        assert!(rt.find("pack").is_none());
        assert_eq!(rt.state.app.widgets[0].label, "Tasks   0 / 1 complete");
        click(&mut rt, "book");
        assert_eq!(rt.state.app.widgets[0].label, "Tasks   1 / 1 complete");
        assert!(rt.state.app.widgets[2].active);
        assert!(rt.state.error.is_none());
    }
}
