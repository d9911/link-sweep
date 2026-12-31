Name: link-sweep
Version: @VERSION@
Release: 1
Summary: @SUMMARY@
License: MIT
URL: @REPOSITORY@
AutoReqProv: no
Requires: glibc >= 2.28, libstdc++
Recommends: xdg-utils
# The files are ready: nothing to compile, strip or index.
%global debug_package %{nil}
%global _build_id_links none
%global _binary_payload w19.zstdio
%global __os_install_post %{nil}

%description
Link Sweep names the reason of every broken link: letter case, a site in a folder,
a file hidden by Jekyll, a file that is not in Git.

%install
cp -a @TREE@/. %{buildroot}/

%files
%defattr(-,root,root,-)
/opt/link-sweep
/usr/bin/link-sweep
/usr/share/applications/link-sweep.desktop
/usr/share/icons/hicolor/*/apps/link-sweep.*
