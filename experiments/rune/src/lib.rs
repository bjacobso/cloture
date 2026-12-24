//! Native Forma session and data-only UI protocol.
use anyhow::{Context, Result, bail, ensure};
use libloading::Library;
use serde::Deserialize;
use std::{collections::HashSet, ffi::c_void, path::Path, ptr};

type Handle = *mut c_void;
type Request = unsafe extern "C" fn(Handle, *const u8, usize, *mut *const u8, *mut usize) -> i32;
type Close = unsafe extern "C" fn(*mut Handle);
type Tokens = Vec<String>;

struct Session {
    handle: Handle,
    request: Request,
    close: Close,
    _library: Library,
}

impl Drop for Session {
    fn drop(&mut self) {
        // Unique handle; library remains loaded until close joins the worker.
        unsafe { (self.close)(&mut self.handle) }
    }
}

impl Session {
    fn open() -> Result<Self> {
        let path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../build")
            .join(libloading::library_filename("forma-v1"));
        // Trusted local build. Function types match native/forma.h.
        unsafe {
            let library = Library::new(&path).with_context(|| path.display().to_string())?;
            let request = *library.get::<Request>(b"forma_v1_request")?;
            let close = *library.get::<Close>(b"forma_v1_close")?;
            let handle = library.get::<unsafe extern "C" fn() -> Handle>(b"forma_v1_open")?();
            ensure!(!handle.is_null(), "Forma worker startup failed");
            Ok(Self {
                handle,
                request,
                close,
                _library: library,
            })
        }
    }

    fn exchange(&mut self, op: &str, name: &str, source: &str, args: &[String]) -> Result<Vec<u8>> {
        let bytes = serde_json::to_vec(&serde_json::json!({
            "op":op, "name":name, "source":source, "args":args,
            "limits":[1000000,10000,128,67108864,1048576,100000,128,1000000]
        }))?;
        let (mut reply, mut size) = (ptr::null(), 0);
        // &mut self excludes concurrent calls. Copy borrowed bytes before returning.
        let status = unsafe {
            (self.request)(
                self.handle,
                bytes.as_ptr(),
                bytes.len(),
                &mut reply,
                &mut size,
            )
        };
        ensure!(
            matches!(status, 0 | 1),
            "{op} {name}: Forma ABI status {status}"
        );
        let data = if size == 0 {
            vec![]
        } else {
            ensure!(!reply.is_null() && size <= 1048576, "invalid Forma reply");
            unsafe { std::slice::from_raw_parts(reply, size).to_vec() }
        };
        if status == 1 {
            bail!("{op} {name}: {}", String::from_utf8_lossy(&data));
        }
        Ok(data)
    }

    fn call(&mut self, name: &str, args: &[String]) -> Result<Tokens> {
        Ok(serde_json::from_slice(
            &self.exchange("call", name, "", args)?,
        )?)
    }
}

#[derive(Debug, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Heading,
    Field,
    Toggle,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Widget {
    pub kind: Kind,
    pub key: String,
    pub label: String,
    pub value: String,
    pub active: bool,
}

// Only decode the UI vocabulary. The model stays in Forma's original wire format.
fn decode(tokens: Tokens) -> Result<Vec<Widget>> {
    let mut iter = tokens.iter().map(String::as_str);
    let n: usize = iter
        .next()
        .and_then(|t| t.strip_prefix('v'))
        .context("expected View")?
        .parse()?;
    let mut keys = HashSet::new();
    let mut widgets = vec![];
    let mut fields = 0;
    for _ in 0..n {
        ensure!(iter.next() == Some("r5"), "expected Widget");
        let mut record = serde_json::Map::new();
        for _ in 0..5 {
            let key = iter
                .next()
                .and_then(|t| t.strip_prefix(':'))
                .context("expected property")?;
            let val = match iter.next().context("missing value")? {
                "t" => true.into(),
                "f" => false.into(),
                s => s
                    .strip_prefix('s')
                    .context("expected string or bool")?
                    .into(),
            };
            ensure!(
                record.insert(key.into(), val).is_none(),
                "duplicate property"
            );
        }
        let w: Widget = serde_json::from_value(record.into())?;
        ensure!(
            !w.key.is_empty() && keys.insert(w.key.clone()),
            "invalid or duplicate key"
        );
        if w.kind == Kind::Field {
            fields += 1;
            ensure!(fields <= 1, "only one field supported");
        }
        widgets.push(w);
    }
    ensure!(iter.next().is_none(), "trailing view data");
    Ok(widgets)
}

pub struct App {
    session: Session,
    model: Tokens,
    pub widgets: Vec<Widget>,
}

impl App {
    pub fn load(path: &Path) -> Result<Self> {
        let mut session = Session::open()?;
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        let read = |p: &Path| std::fs::read_to_string(p).with_context(|| p.display().to_string());
        let project = serde_json::json!({
            "format":"forma-source/v1", "entry":"/experiments/ui/app.lisp",
            "preludes":["/ui.lisp"],
            "files":[
                {"path":"/ui.lisp","source":read(&root.join("experiments/ui/ui.lisp"))?},
                {"path":"/preludes/text.lisp","source":read(&root.join("preludes/text.lisp"))?},
                {"path":"/experiments/ui/app.lisp","source":read(path)?}
            ]
        });
        session.exchange("project", "project", &project.to_string(), &[])?;
        let model = session.call("init", &[])?;
        let widgets = decode(session.call("view", &model)?)?;
        Ok(Self {
            session,
            model,
            widgets,
        })
    }

    pub fn dispatch(&mut self, target: &str, value: &str) -> Result<()> {
        let mut args = self.model.clone();
        args.extend([
            "r2".into(),
            ":target".into(),
            format!("s{target}"),
            ":value".into(),
            format!("s{value}"),
        ]);
        let model = self.session.call("update", &args)?;
        let widgets = decode(self.session.call("view", &model)?)?;
        self.model = model;
        self.widgets = widgets;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_transitions() -> Result<()> {
        let mut app = App::load(Path::new("../ui/tasks.lisp"))?;
        assert_eq!(app.widgets[0].label, "Tasks   1 / 3 complete");
        app.dispatch("search", "rain")?;
        assert_eq!(app.widgets.len(), 3);
        assert_eq!(app.widgets[2].key, "book");
        app.dispatch("book", "")?;
        assert_eq!(app.widgets[0].label, "Tasks   1 / 1 complete");
        app.dispatch("search", "雪\"")?;
        assert_eq!(app.widgets.len(), 2);
        assert_eq!(app.widgets[1].value, "雪\"");
        app.dispatch("search", "")?;
        assert_eq!(app.widgets[0].label, "Tasks   2 / 3 complete");
        app.dispatch("book", "")?;
        assert!(!app.widgets[2].active);
        Ok(())
    }
}
